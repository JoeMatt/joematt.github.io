# Refresh with an authenticated GitHub CLI. Visitors use the checked-in snapshot.
require 'yaml'
require 'json'
require 'cgi'
require 'open3'
require 'date'

Dir.chdir(File.expand_path('..', __dir__))
def github(path)
  output, status = Open3.capture2('gh', 'api', '--paginate', '--slurp', path)
  abort "GitHub lookup failed for #{path}" unless status.success?
  JSON.parse(output).flatten
end

groups = YAML.safe_load(File.read('data/project-directory.yml'))
org = github('orgs/Provenance-Emu/repos?type=public&per_page=100')
by_name = org.to_h { |repo| [repo.fetch('full_name').downcase, repo] }

def entry(group, project, repo)
  abort "Non-public repository: #{project['repo']}" if repo['private']
  tags = [*(project['tags']), *(repo['topics'])]
  tags << 'fork' if repo['fork']
  tags << 'archived' if repo['archived']
  {
    group: group, name: project['name'] || repo.fetch('name'),
    repo: repo['full_name'], website: project['website'], note: project['note'], icon: project['icon'],
    description: project['description'] || repo['description'],
    language: repo['language'], stars: repo['stargazers_count'], forks: repo['forks_count'],
    updated: repo['pushed_at']&.slice(0, 10), tags: tags.uniq
  }.compact
end

featured = groups.flat_map do |group, projects|
  projects.map do |project|
    slug = project['repo']
    repo = slug ? by_name[slug.downcase] || github("repos/#{slug}").fetch(0) : {}
    entry(group, project, repo)
  end
end
known = featured.map { |p| p[:repo] }
extra = org.reject { |repo| known.include?(repo['full_name']) }.map do |repo|
  group = case repo['name']
          when /core|libretro/i then 'Emulator cores'
          when /^PV|kit/i then 'Kits & libraries'
          else 'Provenance organization'
          end
  entry(group, {}, repo)
end
rows = featured + extra.sort_by { |p| p[:repo].downcase }
menu = featured.reject { |p| ['Other projects', 'Music & early work'].include?(p[:group]) }.group_by { |p| p[:group] }.map do |group, projects|
  links = projects.map do |project|
    url = project[:website] || "https://github.com/#{project.fetch(:repo)}"
    %(<a href="#{CGI.escapeHTML(url)}">#{CGI.escapeHTML(project[:name])}</a>)
  end
  "<div><strong>#{CGI.escapeHTML(group)}</strong>#{links.join}</div>"
end
path = 'static-site/index.html'
html = File.read(path)
marker = /(?<=<!-- catalog-menu -->).*?(?=<!-- end-catalog-menu -->)/m
abort 'Missing project menu placeholder' unless html.match?(marker)
File.write(path, html.sub(marker) { menu.join("\n") })
File.write('static-site/catalog/repositories.json', JSON.generate({ date: Date.today.iso8601, projects: rows }) + "\n")
