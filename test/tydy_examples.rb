# frozen_string_literal: true

# Run with a bundle that contains tydy and Steep. Only the scratch projects receive writes.
require "fileutils"
require "json"
require "open3"
require "shellwords"
require "tmpdir"

REFERENCES = File.expand_path("../plugins/reshape/skills/tydy/references", __dir__)
STEEPFILE = File.read(File.join(REFERENCES, "..", "SKILL.md")).match(/^```ruby\n(.*?)^```/m)[1]

def run(*command, expected: 0)
  out, err, status = Open3.capture3(*command)
  unless status.exitstatus == expected
    raise "#{command.shelljoin} returned #{status.exitstatus}, expected #{expected}\n#{out}\n#{err}"
  end
  out
end

def snapshot
  # The rename probe reopens a class outside the Steepfile.
  Dir["{lib,sig}/**/*", "probe.rb"].select { |path| File.file?(path) }.sort.to_h { |path| [path, File.binread(path)] }
end

# Move the entire subclass to the extension, as in the alternate rename trial.
def check_missing_subclass(refs)
  Dir.mktmpdir("reshape-subclass") do |dir|
    FileUtils.cp_r(%w[Steepfile lib sig probe.rb], dir)
    Dir.chdir(dir) do
      %w[lib/game.rb sig/game.rbs].each do |path|
        File.write(path, File.read(path).sub("class TimedStory < Story\nend\n", ""))
      end
      File.write("probe.rb", File.read("probe.rb").sub("class TimedStory\n", "class TimedStory < Story\n"))
      run("bundle", "exec", "steep", "check", "-j1")
      before = snapshot
      rename = %w[bundle exec tydy rename Story#done? at_limit? --checker steep]
      [[refs, "complete", false], [rename, "verdict", "refused"]].each do |args, key, expected|
        rows = run(*args, expected: 1).lines.map { |line| JSON.parse(line) }
        blockers = rows.filter_map { |row| row["blocker"] }
        missing = blockers.any? do |b|
          b["path"] == "probe.rb" && b["reason"].include?("missing from its RBS descendants")
        end
        raise rows.inspect unless missing && rows.last.dig("result", key) == expected
        raise "refusal changed files" unless before == snapshot
        run(RbConfig.ruby, "probe.rb")
      end
    end
  end
end

# Check the proposed contract on a second copy. The main exercise keeps the concrete type.
def check_wider_contract(candidate)
  Dir.mktmpdir("reshape-interface") do |dir|
    FileUtils.cp_r(%w[Steepfile lib sig], dir)
    Dir.chdir(dir) do
      File.write("lib/client.rb", "Board.new.votes(Deck.new)\n")
      check = %w[bundle exec steep check -j1]
      before = run(*check, expected: 1)
      raise before unless before.include?("Ruby::ArgumentTypeMismatch")

      path = "sig/game.rbs"
      signature = File.read(path).sub("(Round round) -> Integer", candidate.fetch("signature"))
      File.write(path, "#{signature}\n#{candidate.fetch('interface')}\n")
      run(*check)
      out = run("bundle", "exec", "tydy", "refs", "Round#cards", "--checker", "steep", expected: 1)
      rows = out.lines.map { |line| JSON.parse(line) }
      blockers = rows.filter_map { |row| row["blocker"] }
      raise out unless rows.last.dig("result", "complete") == false &&
                       blockers.any? { |b| b["line"] == 15 && b["reason"].include?("_WithCards#cards") }
    end
  end
end

# Vary only when the reader runs, keeping the main project untouched.
def check_limit_readers(args)
  Dir.mktmpdir("reshape-load") do |dir|
    FileUtils.cp_r(%w[Steepfile lib sig], dir)
    Dir.chdir(dir) do
      path = "lib/game.rb"
      source = File.read(path)
      signature = File.read("sig/game.rbs")
      trials = [
        ["Defaults::ROUND_LIMIT", "", "blocker", /read may run before .*ROUND_LIMIT is set/],
        ["def self.limit = Defaults::ROUND_LIMIT", "  def self.limit: () -> Integer\n",
         "assumption", /method runs only after .*ROUND_LIMIT is set/]
      ]
      trials.each do |reader, declaration, key, reason|
        File.write(path, source.sub("class Round", "class Scoreboard\n  #{reader}\nend\n\nclass Round"))
        File.write("sig/game.rbs", "class Scoreboard\n#{declaration}end\n" + signature)
        run(RbConfig.ruby, "-r./lib/game", "-e", "raise unless Scoreboard.limit == 3") unless declaration.empty?
        before = snapshot
        rows = run(*args, expected: key == "blocker" ? 1 : 0).lines.map { |line| JSON.parse(line) }
        raise "reader plan changed files" unless snapshot == before
        observations = rows.filter_map { |row| row[key] }
        raise rows.inspect unless observations.any? { |item| item["path"] == path && item["line"] == 6 && reason.match?(item["reason"]) }
      end
    end
  end
end

def exercise_step(command, expected)
  args = Shellwords.split(command)
  raise "unexpected plan #{command}" unless args.take(3) == %w[bundle exec tydy] && !args.include?("--write")

  before = snapshot
  check_limit_readers(args) if args[3] == "move-constant"
  # A pattern specifies the reason an operation must be refused.
  expect_refusal = expected.is_a?(Regexp)
  rows = run(*args, expected: expect_refusal ? 1 : 0).lines.map { |line| JSON.parse(line) }
  result = rows.last.fetch("result")
  raise "plan changed files" unless before == snapshot

  case expected
  when Regexp
    reasons = rows.filter_map { |row| row.dig("blocker", "reason") }
    raise rows.inspect unless result["verdict"] == "refused" && reasons.any? { |r| expected.match?(r) }
  when :refs, :story_refs
    raise result.inspect unless result["complete"] && result["references"] == 3
    if expected == :story_refs
      raise result.inspect unless result["family"] == ["::Story#done?"]
      check_missing_subclass(args)
    end
  when :split_flag
    calls = rows.filter_map { |row| row["candidate"]&.values_at("from", "to") }
    raise rows.inspect unless calls == [["board.caption(vote, true)", "board.masked(vote)"],
                                       ["board.caption(vote, false)", "board.revealed(vote)"]]
    excluded = rows.filter_map { |row| row.dig("excluded", "line") }
    raise rows.inspect unless excluded == [33] && result["candidates"] == 2
    raise rows.inspect unless result["ruby"] == ["def masked(vote) = self.caption(vote, true)",
                                                "def revealed(vote) = self.caption(vote, false)"]
  when :preserve_object
    candidate = rows.filter_map { |row| row["candidate"] }.fetch(0)
    sites = rows.filter_map { |row| row["site"]&.values_at("line", "object") }
    raise rows.inspect unless result["verdict"] == "suggested" && sites == [[13, "vote"]]
    raise rows.inspect unless candidate["entry"] == ["number = vote.round", "points = vote.points"]
  when :fits
    candidates = rows.filter_map { |row| row.dig("candidate", "name") }
    raise rows.inspect unless result.values_at("method", "keyword", "expected") == %w[::Room#record by ::String]
    raise rows.inspect unless candidates == ["room_name"]
  when :delegate
    calls = rows.filter_map { |row| row["candidate"]&.values_at("from", "to") }
    raise rows.inspect unless calls == [["round.cards.size", "round.vote_count"]]
    raise rows.inspect unless result["impact"].include?("respond_to?") && result["ruby"] && result["rbs"]
  when :interface
    candidate = rows.filter_map { |row| row["candidate"] }.fetch(0)
    mapped = rows.filter_map { |row| row["mapping"]&.values_at("line", "from", "to") }
    raise rows.inspect unless result["verdict"] == "suggested" && candidate.fetch("exact_matches").sort == %w[::Deck ::Round]
    raise rows.inspect unless mapped == [[15, "::Round#cards", "::_WithCards#cards"]]
    check_wider_contract(candidate)
  when :route_refs, :route_rename
    # The route must be visible even if the probe itself also triggers a public_send assumption.
    reasons = rows.filter_map { |row| row.dig("assumption", "reason") }
    raise rows.inspect unless reasons.any? { |reason| reason.include?("rooms#reveal") }
    if expected == :route_refs
      kinds = rows.filter_map { |row| row.dig("reference", "kind") }
      raise rows.inspect unless result["complete"] && kinds.sort == %w[def signature]
    else
      kinds = rows.filter_map { |row| row.dig("edit", "kind") }
      raise rows.inspect unless result["verdict"] == "renamable" && kinds.sort == %w[def signature]
    end
  when Hash
    # fill-case can exit 0 with missing symbols. Never turn a query into a write.
    raise rows.inspect unless args[3] == "fill-case" && result == expected
  when "checked", "proven"
    raise rows.inspect if rows.any? { |row| row["blocker"] || row["assumption"] }
    if args[3] == "extract-type"
      candidates = rows.filter_map { |row| row["candidate"] }
      raise rows.inspect unless candidates == [{ "path" => "sig/game.rbs", "line" => 3, "column" => 21 }]
    end
    written = JSON.parse(run(*args, "--write").lines.last).fetch("result")
    raise written.inspect unless written["verdict"] == "written" && written["proof"] == expected
    raise "write changed probe" unless before["probe.rb"] == File.binread("probe.rb")
    raise "no edits for #{command}" if before == snapshot
    if %w[inline-type extract-type].include?(args[3])
      raise "unexpected Ruby edit" unless before["lib/game.rb"] == File.binread("lib/game.rb")
    elsif %w[data-keywords inline-call split-local].include?(args[3])
      raise "unexpected RBS edit" unless before["sig/game.rbs"] == File.binread("sig/game.rbs")
    end
  else
    raise "unknown outcome #{expected.inspect} for #{command}"
  end
  run(RbConfig.ruby, "probe.rb")
  puts "ok #{command} (#{expect_refusal ? :refused : expected})"
end

# The optional third Ruby block models a client outside the checked project.
def check_client(script, expected)
  out, err, status = Open3.capture3(RbConfig.ruby, "-r./lib/game", "-", stdin_data: script)
  if expected == :argument_error
    raise "expected the old client to break" unless !status.success? && err.include?("ArgumentError")
  else
    raise "expected #{expected}, got #{out}#{err}" unless status.success? && out.chomp == expected
  end
end

def exercise(name, expected, client: nil)
  md = File.read(File.join(REFERENCES, "#{name}.md"))
  code, probe, external = md.scan(/^```ruby\n(.*?)^```/m).flatten
  raise "unexpected client for #{name}" unless external.nil? == client.nil?
  signature = md.match(/^```rbs\n(.*?)^```/m)[1]
  commands = md.scan(/^```sh\n(.*?)^```/m).flatten.flat_map(&:lines).map(&:strip)
  raise "unexpected steps for #{name}" unless commands.size == expected.size

  Dir.mktmpdir("reshape-#{name}") do |dir|
    Dir.chdir(dir) do
      Dir.mkdir("lib")
      Dir.mkdir("sig")
      File.write("Steepfile", STEEPFILE)
      File.write("lib/game.rb", code)
      File.write("sig/game.rbs", signature)
      File.write("probe.rb", probe)
      run(RbConfig.ruby, "probe.rb")
      run("bundle", "exec", "steep", "check", "-j1")
      check_client(external, client.first) if client
      commands.zip(expected).each { |command, outcome| exercise_step(command, outcome) }
      check_client(external, client.last) if client
      yield File.read("lib/game.rb"), File.read("sig/game.rbs")
      run("bundle", "exec", "steep", "check", "-j1")
    end
  end
end

exercise("move", ["checked", :refs, "checked", "checked"]) do |code|
  raise code unless code.include?("return :no_cards_yet if story.unplayed?")
end
exercise("rename", [
  /&:done\?/, "checked", :story_refs, /TimedStory#at_limit\? already exists in Ruby/,
  "proven", /__method__ observes the method name/
]) do |code, signature|
  raise code unless code.include?("stories.map { _1.at_round_limit? }")
  raise signature unless signature.include?("def at_round_limit?: () -> bool")
end
exercise("routes", [:route_refs, /rooms#reveal/, :route_rename, /rooms#reveal/, "checked"]) do |code, signature|
  raise code unless code.include?("def reveal\n    reveal_status\n") && code.include?("private def reveal_status")
  raise signature unless signature.include?("private def reveal_status: () -> Symbol")
end
exercise("keyword", ["checked", "checked", :fits], client: ['["Aki", 5]', :argument_error]) do |code|
  raise code unless code.include?("room.record(score, by: name)")
end
exercise("cards", [:refs, :delegate, :interface]) do
  run(RbConfig.ruby, "-r./lib/game", "-e", "raise unless Board.new.votes(Deck.new) == 6")
end
exercise("inline-call", ["checked"], client: ["[20, 20, 20]", "[10, 20, 20]"]) do |code|
  raise code unless code.include?("def preview(cards)\n    score(cards)")
  raise code unless code.include?("def report(cards)\n    total(cards)") && code.include?("def total(cards) = score(cards)")
end
exercise("data-keywords", ["checked"]) do |code|
  raise code unless code.include?("Vote.new(round: current_round, points: score)")
end
exercise("reuse", ["checked", /defined\? observes whether rank_scores exists/, "checked", "checked"]) do |code, signature|
  raise code unless code.include?("scores = cards.compact\n    distinct_scores(scores)") && code.scan(".uniq.sort").size == 1
  raise signature unless signature.include?("private def distinct_scores:")
end
exercise("visibility", [:split_flag, :preserve_object]) do |code|
  raise code unless code.include?("board.caption(vote, voting)") && code.include?("label(vote.round, vote.points)")
end
exercise("limit", ["checked", "checked", :refs, "checked"]) do |code, signature|
  raise code if code.include?("Defaults") || signature.include?("Defaults")
  raise code unless code.include?("Round.at_limit?(@number)") && code.include?("number >= Round::ROUND_LIMIT")
  raise signature unless signature.include?("ROUND_LIMIT: ::Integer") && signature.include?("def self.at_limit?:")
end

aliased = { "at" => "lib/game.rb:4", "missing" => %w[:closed :paused], "complete" => false }
literal = aliased.merge("missing" => [":paused"])
exercise("cases", [aliased, "checked", literal, "checked", aliased]) do |_, signature|
  raise signature if signature.include?("type status")
  raise signature unless signature.include?("type voting_state = :closed | :open | :paused")
  raise signature unless signature.include?("def vote_label: ((voting_state))")
  raise signature unless signature.include?("def chat_open?: ((:closed | :open | :paused))")
end
