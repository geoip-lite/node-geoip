var https = require('https');
var { Readable } = require('stream');
var { ZipFile } = require('yazl');

var ROWS = 5000;

function zip(files) {
	var zipfile = new ZipFile();
	Object.entries(files).forEach(([name, text]) => zipfile.addBuffer(Buffer.from(text), name));
	zipfile.end();
	return zipfile.outputStream;
}

function blocks(network) {
	return 'header\n' + Array.from({ length: ROWS }, function (_, i) {
		return network(i) + ',1,1,,0,0,12345,40.5,-73.5,10\n';
	}).join('');
}

function archive(type) {
	var prefix = 'GeoLite2-' + type + '-';
	return zip({
		[prefix + 'Locations-en.csv']: 'header\n1,en,NA,"North America",US,"United States",NY,"New York",,,"New York",501,America/New_York,0\n',
		[prefix + 'Blocks-IPv4.csv']: blocks(i => '1.' + (i >> 8) + '.' + (i & 255) + '.0/24'),
		[prefix + 'Blocks-IPv6.csv']: blocks(i => '2001:' + i.toString(16) + '::/32')
	});
}

https.get = function (options, onResponse) {
	var type = options.path.match(/GeoLite2-(\w+)-CSV/)[1];
	var response = options.path.includes('sha256') ? Readable.from([type + '-checksum']) : archive(type);
	response.statusCode = Number(process.env.MOCK_STATUS || 200);
	setImmediate(onResponse, response);
	return { destroy() {} };
};
