var { describe, it, beforeEach, afterEach } = require('node:test');
var assert = require('node:assert');
var { spawnSync } = require('node:child_process');
var fs = require('node:fs');
var os = require('node:os');
var path = require('node:path');

var MOCK_ROWS = 5000;

describe('updatedb', function () {
	var dir;

	beforeEach(function () {
		dir = fs.mkdtempSync(path.join(os.tmpdir(), 'geoip-'));
		fs.mkdirSync(path.join(dir, 'data'));
	});

	afterEach(function () {
		fs.rmSync(dir, { recursive: true, force: true });
	});

	function run(args, env) {
		return spawnSync(process.execPath, [
			'-r', path.join(__dirname, 'updatedb-mock.js'),
			path.join(__dirname, '../scripts/updatedb.js'),
			...args
		], {
			encoding: 'utf8',
			env: {
				...process.env, http_proxy: '', https_proxy: '', LICENSE_KEY: 'test',
				GEODATADIR: path.join(dir, 'data'), GEOTMPDIR: path.join(dir, 'tmp'), ...env
			}
		});
	}

	function assertComplete(result) {
		assert.strictEqual(result.status, 0, result.stdout + result.stderr);
		Object.entries({
			'geoip-country.dat': MOCK_ROWS * 10,
			'geoip-country6.dat': MOCK_ROWS * 34,
			'geoip-city-names.dat': 88,
			'geoip-city.dat': MOCK_ROWS * 24,
			'geoip-city6.dat': MOCK_ROWS * 48
		}).forEach(function ([name, size]) {
			assert.strictEqual(fs.statSync(path.join(dir, 'data', name)).size, size, name);
		});
	}

	it('should write every network with force', function () {
		assertComplete(run(['force']));
		assert.ok(!fs.existsSync(path.join(dir, 'data/city.checksum')));
		assert.ok(!fs.existsSync(path.join(dir, 'tmp')), 'should remove temporary files');

		global.geodatadir = path.join(dir, 'data');
		var geoip = require('../lib/geoip');
		['1.19.135.1', '2001:1387::1'].forEach(function (ip) { // last networks
			var actual = geoip.lookup(ip);
			assert.strictEqual(actual.country, 'US');
			assert.strictEqual(actual.city, 'New York');
			assert.deepStrictEqual(actual.ll, [40.5, -73.5]);
		});
	});

	it('should store checksums and skip databases that are up to date', function () {
		assertComplete(run([]));
		assert.strictEqual(fs.readFileSync(path.join(dir, 'data/city.checksum'), 'utf8'), 'City-checksum');

		var result = run([]);
		assertComplete(result);
		assert.match(result.stdout, /"city" is up to date/);
		assert.doesNotMatch(result.stdout, /Processing/);
	});

	it('should fail on an HTTP error', function () {
		var result = run(['force'], { MOCK_STATUS: '401' });
		assert.strictEqual(result.status, 1);
		assert.match(result.stdout, /HTTP Request Failed \[401/);
	});

	it('should fail without a license key', function () {
		var result = run([], { LICENSE_KEY: undefined });
		assert.strictEqual(result.status, 1);
		assert.match(result.stdout, /Missing license_key/);
	});
});
