import React, { useState } from 'react';
import QuestionCircle from '@splunk/react-icons/QuestionCircle';
import Button from '@splunk/react-ui/Button';
import Drawer from '@splunk/react-ui/Drawer';
import Link from '@splunk/react-ui/Link';
import Modal from '@splunk/react-ui/Modal';

function FullGuide() {
    return <Link className="scd-guide-link" appearance="standalone" openInNewContext to="user_guide#workspace-quick-start">View full guide</Link>;
}

export function WorkspaceHelp() {
    const [open, setOpen] = useState(false);
    const trigger = React.useRef<HTMLButtonElement | HTMLAnchorElement | null>(null);
    return <>
        <Button elementRef={trigger} appearance="subtle" hideLabel label="Workspace quick guide" title="Workspace quick guide"
            icon={<QuestionCircle aria-hidden="true" />} onClick={() => setOpen(true)} />
        <Drawer divider="header" position="page" open={open} returnFocus={trigger} width="min(420px, 100vw)"
            onRequestClose={() => setOpen(false)}>
            <Drawer.Header title="Workspace quick guide" />
            <Drawer.Body className="scd-insights-layer-content">
                <div className="space-y-5">
                    <section>
                        <h3 className="font-bold">Read the dashboard</h3>
                        <p>Select the workspace title to switch views. Choose a time range and scan the headline metrics in the Signal Rail. Expand a section and use its arrows to see more tiles.</p>
                    </section>
                    <section>
                        <h3 className="font-bold">Try adding a tile</h3>
                        <ol className="scd-guide-steps list-decimal pl-5 space-y-2">
                            <li>Open the section menu (⋮) and choose <strong>Add search</strong>.</li>
                            <li>Choose <strong>Add for me</strong> to try a tile in this browser. <strong>Add for everyone</strong> changes the shared workspace.</li>
                            <li>Search for “packet loss” and add a result. For more choices, open <strong>Advanced filters</strong> and select <strong>Entire catalogue</strong>.</li>
                        </ol>
                    </section>
                    <section>
                        <h3 className="font-bold">Manage workspaces and sections</h3>
                        <p>Workspace managers can select the workspace title, then <strong>Edit workspaces</strong> to create or duplicate a view and choose its sections.</p>
                        <p>To rename, hide or show a section, open its menu (⋮) and choose <strong>Edit section titles</strong>.</p>
                    </section>
                    <FullGuide />
                </div>
            </Drawer.Body>
        </Drawer>
    </>;
}

export function EditorHelp({ sections = false, onOpenChange }: { sections?: boolean; onOpenChange?: (open: boolean) => void }) {
    const [open, setOpen] = useState(false);
    const trigger = React.useRef<HTMLButtonElement | HTMLAnchorElement | null>(null);
    const toggle = (next: boolean) => {
        setOpen(next);
        onOpenChange?.(next);
    };
    const title = sections ? 'Section quick guide' : 'Workspace quick guide';
    return <>
        <Button elementRef={trigger} appearance="subtle" hideLabel label={title} title={title}
            icon={<QuestionCircle aria-hidden="true" />} onClick={() => toggle(true)} />
        <Modal open={open} className="scd-editor-guide" returnFocus={trigger} closeOnClickAway={false}
            onRequestClose={() => toggle(false)} style={{ width: 'min(460px, 94vw)' }}>
            <Modal.Header title={title} />
            <Modal.Body className="scd-insights-layer-content">
                <div className="space-y-2 pb-3">
                    {sections ? <>
                        <p>Change a title, then select <strong>Save</strong>. Use <strong>Hide</strong> or <strong>Show</strong> for a specific section. Keep at least one visible.</p>
                        <p><strong>Add section</strong> reveals the next hidden section until you reach the limit. To include a new area, choose <strong>Edit workspaces</strong> from the workspace title and update <strong>Workspace sections</strong>.</p>
                    </> : <>
                        <p>Choose <strong>New</strong> to start from a template or <strong>Duplicate</strong> to copy a workspace. Editing a shared workspace affects its viewers.</p>
                        <p>Try “Morning operations” with the ID <code>morning_ops</code>. Start a unique ID with a lowercase letter and use lowercase letters, numbers and underscores.</p>
                        <p>Choose at least one area under <strong>Workspace sections</strong>, check the tile count and map placement, then select <strong>Save workspace</strong>.</p>
                    </>}
                    <FullGuide />
                </div>
            </Modal.Body>
        </Modal>
    </>;
}
