# frozen_string_literal: true

# The repo's package.json, for apps that install our JavaScript and CSS as an npm package
describe 'package.json' do # rubocop:disable RSpec/DescribeClass
  let(:root) { BrowseEverything::Engine.root }
  let(:package) { JSON.parse(root.join('package.json').read) }

  # When you change the version in lib/browse_everything/version.rb, change it in package.json too
  it "has the gem's version, in npm's format" do
    npm_version = BrowseEverything::VERSION.sub(/\.(?=[a-z])/, '-') # 2.0.0.alpha.2 -> 2.0.0-alpha.2
    expect(package['version']).to eq(npm_version)
  end

  it 'exports files that exist' do
    expect(package['exports'].values.map { |path| root.join(path) }).to all(be_file)
  end
end
