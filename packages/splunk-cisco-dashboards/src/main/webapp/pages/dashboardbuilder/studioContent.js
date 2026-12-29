// Studio owns the rendered controls. Limit compatibility repairs to this editor.
const GROUP = '[data-test="control-group"]';
const EMPTY = 'No search results returned';

function connectLabel(group) {
    const label = group.querySelector('label[data-test="label"]');
    const controls = group.querySelector('[data-test="controls"]');
    if (!label?.id || !controls || label.closest(GROUP) !== group) {return;}

    const radio = controls.querySelector('button[role="radio"][aria-checked="true"]');
    const input = controls.querySelector('input:not([type="hidden"]), textarea, select');
    if (label.control && !label.control.hasAttribute('data-studio-value')) {return;}
    const summary = group.querySelector('output[data-studio-value]');
    if (input) {
        summary?.remove();
        if (!input.id) {input.id = `${label.id}-control`;}
        if (label.htmlFor !== input.id) {label.htmlFor = input.id;}
        return;
    }

    // Read-only values have no input. Expose the current value without
    // directing a label click to the adjacent Remove image action.
    const layout = controls.querySelector('strong[data-test="typography"]');
    const image = controls.querySelector('[data-test="image-remove-button"]');
    if (!layout && !image && !radio) {return;}
    const output = summary || group.ownerDocument.createElement('output');
    if (!summary) {
        output.id = `${label.id}-value`;
        output.dataset.studioValue = 'true';
        output.style.cssText = 'position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)';
        group.append(output);
    }
    const value = layout?.textContent || radio?.textContent || 'Image configured';
    if (output.value !== value) {output.value = value;}
    if (label.htmlFor !== output.id) {label.htmlFor = output.id;}
}

export function bindStudioContent(root, showEmptyState) {
    if (!root) {return undefined;}
    const doc = root.ownerDocument;
    const { MutationObserver, NodeFilter } = doc.defaultView;
    const inspect = (node) => {
        if (node.nodeType === 3) {
            const parent = node.parentElement;
            if (parent && !parent.children.length && node.data.trim() === EMPTY &&
                parent.textContent.trim() === EMPTY) {showEmptyState(parent);}
        } else if (node.matches(GROUP)) {
            connectLabel(node);
        } else if (node.matches('input:not([name]):not([id]), textarea:not([name]):not([id])')) {
            const label = node.getAttribute('aria-label');
            if (label === 'Dashboard title') {node.setAttribute('name', 'dashboard-title');}
            if (label === 'Dashboard description') {node.setAttribute('name', 'dashboard-description');}
        }
    };
    function visit(node) {
        if (node.nodeType === 3) {
            inspect(node);
            return;
        }
        if (node.nodeType !== 1 || node.closest('svg')) {return;}
        inspect(node);
        const walker = doc.createTreeWalker(node, NodeFilter.SHOW_ELEMENT + NodeFilter.SHOW_TEXT, {
            acceptNode: (child) => child.localName === 'svg' ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT,
        });
        while (walker.nextNode()) {inspect(walker.currentNode);}
    }

    // Chart engines append thousands of SVG nodes per draw. Never rescan
    // the mutation target or revisit descendants of an already queued root.
    const observer = new MutationObserver((records) => {
        const added = new Set();
        const groups = new Set();
        for (const { target, addedNodes } of records) {
            if (target.namespaceURI === 'http://www.w3.org/2000/svg') {continue;}
            const group = target.closest?.(GROUP);
            if (group) {groups.add(group);}
            addedNodes.forEach((node) => added.add(node));
        }
        for (const node of added) {
            if (!root.contains(node)) {continue;}
            let ancestor = node.parentNode;
            while (ancestor && ancestor !== root && !added.has(ancestor)) {ancestor = ancestor.parentNode;}
            if (ancestor === root) {visit(node);}
        }
        groups.forEach(connectLabel);
    });
    visit(root);
    observer.observe(root, { childList: true, subtree: true, attributeFilter: ['for', 'aria-checked'] });
    return () => observer.disconnect();
}
