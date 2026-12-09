// The published charting bundle has two copies of its logger and two progressive
// rendering overrides. Patch the pinned distribution without tracking a minified diff.
const crypto = require('node:crypto');
const fs = require('node:fs');

const bundle = require.resolve('@splunk/charting-bundle');
const digest = (source) => crypto.createHash('sha256').update(source).digest('hex');
const originalDigest = '3c29649947cf5df470f272952a2312317c892febfd981f54cb5dd08c2233383f';
const patchedDigest = '8cb26921152937eb91057062d14a0002459780915fec53d28e94432413fc9f9f';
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
