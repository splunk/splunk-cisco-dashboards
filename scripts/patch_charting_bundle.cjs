// The published charting bundle has two copies of its logger and two progressive
// rendering overrides. Patch the pinned distribution without tracking a minified diff.
const crypto = require('node:crypto');
const fs = require('node:fs');

const bundle = require.resolve('@splunk/charting-bundle');
const digest = (source) => crypto.createHash('sha256').update(source).digest('hex');
const originalDigest = '580786a19c2c982b0deae961c3e249de673095811dc1a8e5c4737b9d229d70d1';
const patchedDigest = '9f5c14afb223ee6b1149dc43b40be67f70c1dfa1de04b4406d089054431ed6ab';
const source = fs.readFileSync(bundle, 'utf8');

if (digest(source) !== patchedDigest) {
    if (digest(source) !== originalDigest) {
        throw new Error('Review the charting compatibility fixes against the installed @splunk/charting-bundle.');
    }
    const forEach = 'function(array,callback,context){return Array.prototype.forEach.call(array,callback,context)}';
    const debug = 'function(){if(new URLSearchParams(window.location.search).get("canvasDebug")==="1"){return d("debug").apply(null,arguments)}}';
    const patched = source
        .replaceAll('v=r.debug=d("debug")', 'v=r.debug=' + debug)
        .replace('Nt=z.default.each,Vt=mt.options', 'Nt=' + forEach + ',Vt=mt.options')
        .replace('wt=z.default.each,Nt=mt.axes', 'wt=' + forEach + ',Nt=mt.axes');

    if (digest(patched) !== patchedDigest) {
        throw new Error('Could not apply all charting compatibility fixes.');
    }
    const temporary = bundle + '.' + process.pid + '.tmp';
    try {
        fs.writeFileSync(temporary, patched, { flag: 'wx', mode: fs.statSync(bundle).mode });
        fs.renameSync(temporary, bundle);
    } finally {
        fs.rmSync(temporary, { force: true });
    }
}
