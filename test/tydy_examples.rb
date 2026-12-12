# frozen_string_literal: true

# Run with a bundle that contains tydy and Steep. Only the scratch projects receive writes.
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
  Dir["{lib,sig}/**/*"].select { |path| File.file?(path) }.sort.to_h { |path| [path, File.binread(path)] }
end

def exercise_step(command, expected)
  args = Shellwords.split(command)
  raise "unexpected plan #{command}" unless args.take(3) == %w[bundle exec tydy] && !args.include?("--write")

  before = snapshot
  rows = run(*args, expected: expected == :refused ? 1 : 0).lines.map { |line| JSON.parse(line) }
  result = rows.last.fetch("result")
  raise "plan changed files" unless before == snapshot

  case expected
  when :refused
    reasons = rows.filter_map { |row| row.dig("blocker", "reason") }
    raise rows.inspect unless result["verdict"] == "refused" && reasons.any? { |r| r.include?("&:done?") }
  when :refs
    raise result.inspect unless result["complete"] && result["references"] == 3
  when Hash
    # fill-case can exit 0 with missing symbols. Never turn a query into a write.
    raise rows.inspect unless args[3] == "fill-case" && result == expected
  else
    raise rows.inspect if rows.any? { |row| row["blocker"] || row["assumption"] }
    if args[3] == "extract-type"
      candidates = rows.filter_map { |row| row["candidate"] }
      raise rows.inspect unless candidates == [{ "path" => "sig/game.rbs", "line" => 3, "column" => 21 }]
    end
    written = JSON.parse(run(*args, "--write").lines.last).fetch("result")
    raise written.inspect unless written["verdict"] == "written" && written["proof"] == expected
    raise "no edits for #{command}" if before == snapshot
    if %w[inline-type extract-type].include?(args[3])
      raise "unexpected Ruby edit" unless before["lib/game.rb"] == File.binread("lib/game.rb")
    elsif args[3] == "data-keywords"
      raise "unexpected RBS edit" unless before["sig/game.rbs"] == File.binread("sig/game.rbs")
    end
  end
  run(RbConfig.ruby, "probe.rb")
  puts "ok #{command} (#{expected})"
end

def exercise(name, expected)
  md = File.read(File.join(REFERENCES, "#{name}.md"))
  code, probe = md.scan(/^```ruby\n(.*?)^```/m).flatten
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
      # Only the board contract survives the keyword conversion.
      client = [RbConfig.ruby, "-r./lib/game", "-e", 'Room.new.record(5, "Aki")']
      run(*client) if name == "keyword"
      commands.zip(expected).each { |command, outcome| exercise_step(command, outcome) }
      if name == "keyword"
        _, error, status = Open3.capture3(*client)
        raise "expected the old client to break" unless !status.success? && error.include?("ArgumentError")
      end
      yield File.read("lib/game.rb"), File.read("sig/game.rbs")
      run("bundle", "exec", "steep", "check", "-j1")
    end
  end
end

exercise("move", ["checked", :refs, "checked", "checked"]) do |code|
  raise code unless code.include?("return :no_cards_yet if story.unplayed?")
end
exercise("rename", [:refused, "checked", "proven"]) do |code|
  raise code unless code.include?("stories.map { _1.at_round_limit? }")
end
exercise("keyword", ["checked", "checked"]) do |code|
  raise code unless code.include?("room.record(score, by: name)")
end
exercise("data-keywords", ["checked"]) do |code|
  raise code unless code.include?("Vote.new(round: current_round, points: score)")
end
exercise("reuse", ["checked", "checked"]) do |code, signature|
  raise code unless code.include?("distinct_scores(cards)") && code.scan(".uniq.sort").size == 1
  raise signature unless signature.include?("private def distinct_scores:")
end
exercise("limit", ["checked", "checked", :refs, "checked"]) do |code, signature|
  raise code if code.include?("Defaults") || signature.include?("Defaults")
  raise code unless code.include?("Round.at_limit?(@number)") && code.include?("number >= Round::ROUND_LIMIT")
  raise signature unless signature.include?("ROUND_LIMIT: Integer") && signature.include?("def self.at_limit?:")
end

aliased = { "at" => "lib/game.rb:4", "missing" => %w[:closed :paused], "complete" => false }
literal = aliased.merge("missing" => [":paused"])
exercise("cases", [aliased, "checked", literal, "checked", aliased]) do |_, signature|
  raise signature if signature.include?("type status")
  raise signature unless signature.include?("type voting_state = :closed | :open | :paused")
  raise signature unless signature.include?("def vote_label: ((voting_state))")
  raise signature unless signature.include?("def chat_open?: ((:closed | :open | :paused))")
end
