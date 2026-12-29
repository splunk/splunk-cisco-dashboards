const { test } = require('node:test');
const assert = require('node:assert/strict');
const { Window } = require('happy-dom');
const fs = require('node:fs');
const path = require('node:path');

const source = fs.readFileSync(path.join(__dirname,
    '../src/main/webapp/pages/dashboardbuilder/studioContent.js'), 'utf8');

async function setup(t) {
    const { bindStudioContent } = await import('data:text/javascript,' + encodeURIComponent(source));
    const win = new Window();
    t.after(() => win.happyDOM.close());
    const root = win.document.createElement('div');
    win.document.body.append(root);
    const settle = () => win.happyDOM.waitUntilComplete();
    return { root, bindStudioContent, settle };
}

test('Studio associates grouped captions and native inputs without overriding valid labels', async t => {
    const { root, bindStudioContent, settle } = await setup(t);
    root.innerHTML = '<input aria-label="Dashboard title"><input aria-label="Dashboard description" name="existing">';
    const disconnect = bindStudioContent(root, assert.fail);
    assert.equal(root.firstChild.name, 'dashboard-title');
    assert.equal(root.lastChild.name, 'existing');
    const group = root.ownerDocument.createElement('div');
    group.dataset.test = 'control-group';
    group.innerHTML = '<label data-test="label" for="wrapper" id="caption">Opacity</label>' +
        '<div data-test="controls"><div id="wrapper"><input id="percent"></div></div>';
    root.append(group);
    await settle();
    assert.equal(group.firstChild.htmlFor, 'percent');
    group.lastChild.innerHTML = '<div role="radiogroup" aria-labelledby="caption"><button role="radio" aria-checked="true">Auto</button></div>';
    await settle();
    assert.equal(group.firstChild.htmlFor, group.querySelector('output').id);
    assert.equal(group.querySelector('output').value, 'Auto');
    group.querySelector('[data-test="controls"]').innerHTML = '<input>';
    await settle();
    assert.equal(group.querySelector('output'), null);
    assert.ok(group.querySelector('input').id);
    assert.equal(group.firstChild.htmlFor, group.querySelector('input').id);
    disconnect();
});

test('Studio handles new empty messages once, skips SVG, and disconnects on unmount', async t => {
    const { root, bindStudioContent, settle } = await setup(t);
    const seen = [];
    const disconnect = bindStudioContent(root, node => seen.push(node));
    const message = 'No search results returned';
    root.insertAdjacentHTML('beforeend', '<svg><text>' + message + '</text></svg>');
    const div = root.ownerDocument.createElement('div');
    root.append(div);
    div.textContent = message;
    root.ownerDocument.body.append(message);
    await settle();
    assert.equal(seen.length, 1);
    assert.equal(seen[0], div);
    disconnect();
    root.innerHTML = '<span>' + message + '</span>';
    await settle();
    assert.equal(seen.length, 1);
});
