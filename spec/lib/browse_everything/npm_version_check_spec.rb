# frozen_string_literal: true

require 'tmpdir'

describe BrowseEverything::NpmVersionCheck do
  # A stand-in for the app's root folder
  let(:app_root) { Pathname.new(Dir.mktmpdir) }

  before { allow(Rails.logger).to receive(:warn) }

  after { app_root.rmtree }

  def list_package(requested, key: 'dependencies')
    app_root.join('package.json').write({ key => { 'browse-everything' => requested } }.to_json)
  end

  def run(on_mismatch = :raise)
    described_class.new(app_root, on_mismatch: on_mismatch).run
  end

  # In most of these on_mismatch is :raise, so any mismatch found raises an error

  context 'when package.json asks for a different version from the gem' do
    before { list_package('github:samvera/browse-everything#v1.2.3.beta.1') }

    it 'logs a warning with both versions and how to fix it, for :warn' do
      run(:warn)
      expect(Rails.logger).to have_received(:warn)
        .with(/1\.2\.3\.beta\.1.*#{Regexp.escape(BrowseEverything::VERSION)}.*npm install github:samvera/)
    end

    it 'raises an error for :raise' do
      expect { run(:raise) }.to raise_error(described_class::MismatchError, /1\.2\.3\.beta\.1/)
    end

    it 'does nothing for :ignore' do
      run(:ignore)
      expect(Rails.logger).not_to have_received(:warn)
    end

    it 'finds the package in devDependencies too' do
      list_package('github:samvera/browse-everything#v1.2.3', key: 'devDependencies')
      expect { run }.to raise_error(described_class::MismatchError)
    end

    it 'finds a version with no git tag' do
      list_package('1.2.3')
      expect { run }.to raise_error(described_class::MismatchError)
    end
  end

  # A git tag is written like the gem's version, and an npm version with a dash
  ['github:samvera/browse-everything#v2.0.0.alpha.2', '2.0.0-alpha.2'].each do |requested|
    it "accepts the gem's version, as #{requested}" do
      stub_const('BrowseEverything::VERSION', '2.0.0.alpha.2')
      list_package(requested)
      expect { run }.not_to raise_error
    end
  end

  [
    'github:samvera/browse-everything',
    'github:samvera/browse-everything#main',
    'github:samvera/browse-everything#1234567',
    'github:samvera/browse-everything#semver:^1.2.3',
    '^1.2.3',
    'file:../browse-everything'
  ].each do |requested|
    it "does nothing for #{requested}, which isn't an exact version" do
      list_package(requested)
      expect { run }.not_to raise_error
    end
  end

  it 'does nothing if the app has no package.json' do
    expect { run }.not_to raise_error
  end

  it "does nothing if the app's package.json does not list the package" do
    app_root.join('package.json').write({ 'dependencies' => { 'bootstrap' => '^5.3.0' } }.to_json)
    expect { run }.not_to raise_error
  end

  it 'does nothing if package.json is not valid JSON' do
    app_root.join('package.json').write('{')
    expect { run }.not_to raise_error
  end

  it 'rejects an unknown setting' do
    expect { run(:explode) }.to raise_error(ArgumentError, /npm_version_mismatch must be :warn, :raise or :ignore/)
  end

  it 'is set to :warn by default' do
    expect(Rails.application.config.browse_everything.npm_version_mismatch).to eq(:warn)
  end
end
