# Checks that the hidden layout previews under static-site/preview/ stay hidden and CSP-safe.
Encoding.default_external = Encoding::UTF_8
Dir.chdir(File.expand_path('..', __dir__))

pages = Dir['static-site/preview/*/index.html'].sort
errors = []
errors << 'no preview pages found' if pages.empty?
%w[bento tabs reel].each do |name|
  errors << "missing static-site/preview/#{name}/index.html" unless File.exist?("static-site/preview/#{name}/index.html")
end

pages.each do |page|
  html = File.read(page)
  errors << "#{page}: missing noindex robots meta" unless html.match?(/<meta name="robots" content="noindex,nofollow">/)
  errors << "#{page}: missing <noscript>" unless html.include?('<noscript>')
  html.scan(/<script\b[^>]*>/).each do |tag|
    errors << "#{page}: inline script #{tag}" unless tag.include?('src=')
  end
end

%w[static-site/sitemap.xml static-site/llms.txt].each do |file|
  errors << "#{file} mentions /preview/" if File.exist?(file) && File.read(file).include?('/preview/')
end

(Dir['static-site/**/*.html'] - Dir['static-site/preview/**/*.html']).each do |file|
  next if File.symlink?(file)
  errors << "#{file} links to /preview/" if File.read(file).include?('/preview/')
end

abort(errors.map { |e| "FAIL #{e}" }.join("\n")) unless errors.empty?
puts "previews ok (#{pages.size} pages)"
