import React, { createContext, useContext } from "react";
import Button from "@splunk/react-ui/Button";
import Dropdown from "@splunk/react-ui/Dropdown";
import Menu from "@splunk/react-ui/Menu";
import { DiagnoseIcon } from './DiagnosticInfo';
import {
  Database,
  ExternalLink,
  Maximize2,
  MoreVertical,

  Settings2,
  EyeOff,
  Trash2,
} from "@/common/icons/SuiIcon";
import AskAiIcon from "@/common/components/AskAiIcon";
import { splunkSearchbaseUrl } from "@/common/lib/splunkSearchUrl";

export interface TileRemovalAction {
  kind: "hide" | "remove";
  ask?: (trigger: HTMLElement | null) => void;
  label: string;
  onClick: () => void;
}

export const TileRemovalActionContext = createContext<TileRemovalAction | null>(
  null,
);

interface TileActionEnvironment {
  announce: (message: string) => void;
  returnFocus: () => void;
}

export const TileActionEnvironmentContext =
  createContext<TileActionEnvironment | null>(null);

interface TileActionMenuProps {
  label: string;
  /** Native link target for reliable popup-safe Search drilldowns. */
  openInSearchHref?: string;
  onOpenInSearch?: () => void;
  searchbaseId?: string;
  onExpand?: (returnFocus?: HTMLElement | null) => void;
  onConfigure?: (returnFocus?: HTMLElement | null) => void;
  isCustomized?: boolean;
}

interface TileDrilldownButtonProps {
  label: string;
  onOpenDetailTable?: () => void;
  detailTableTitle?: string;
}

const ActionIcon: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <span
    aria-hidden="true"
    className="inline-flex h-4 w-4 items-center justify-center"
  >
    {children}
  </span>
);

export const PanelResultsContext = createContext<(() => void) | undefined>(undefined);

export function TilePlot({ label, children }: { label: string; children: React.ReactNode }) {
  const open = useContext(PanelResultsContext);
  const trigger = React.useRef<HTMLButtonElement>(null);
  if (!open) {return children;}
  // The keyboard control is a sibling so the chart keeps its accessible summary
  // and pointer events (including data-point tooltips) reach the visualization.
  return (
    <div role="presentation" className="scd-tile-plot relative flex flex-1 flex-col min-w-0 min-h-0"
      onClick={() => {
        trigger.current?.focus({ preventScroll: true });
        open();
      }}>
      <button type="button" ref={trigger} className="sr-only" data-tile-control="true"
        aria-haspopup="dialog" aria-label={`View results for ${label}`} />
      {children}
    </div>
  );
}

export const TileDrilldownButton: React.FC<TileDrilldownButtonProps & { table?: boolean }> = ({
  label, onOpenDetailTable, detailTableTitle, table,
}) => {
  const open = useContext(PanelResultsContext);
  return <>
    {onOpenDetailTable && <Button appearance="subtle" data-tile-control="true" hideLabel aria-haspopup="dialog"
      icon={<DiagnoseIcon />} label={`Diagnose ${label} · ${detailTableTitle || 'Open linked searches'}`}
      onClick={onOpenDetailTable} />}
    {table && open && <Button appearance="subtle" data-tile-control="true" hideLabel aria-haspopup="dialog"
      icon={<Maximize2 aria-hidden="true" />} label={`View results for ${label}`} onClick={open} />}
  </>;
};

export const TileActionMenu: React.FC<TileActionMenuProps> = ({
  label,
  openInSearchHref,
  onOpenInSearch,
  searchbaseId,
  onExpand,
  onConfigure,
  isCustomized = false,
}) => {
  const toggleRef = React.useRef<HTMLAnchorElement | HTMLButtonElement>(null);
  const removalAction = useContext(TileRemovalActionContext);
  const actionEnvironment = useContext(TileActionEnvironmentContext);
  if (
    !openInSearchHref &&
    !onOpenInSearch &&
    !searchbaseId &&
    !onExpand &&
    !onConfigure &&
    !removalAction
  ) {
    return null;
  }

  const openInSearch = () => {
    onOpenInSearch?.();
    window.requestAnimationFrame(() => toggleRef.current?.focus());
  };

  const openInSearchbase = () => {
    if (!searchbaseId) {
        return;
    }
    window.open(
      splunkSearchbaseUrl(searchbaseId),
      "_blank",
      "noopener,noreferrer",
    );
    window.requestAnimationFrame(() => toggleRef.current?.focus());
  };

  const configure = () => onConfigure?.(toggleRef.current);
  const expand = () => onExpand?.(toggleRef.current);

  const removeOrHide = () => {
    if (!removalAction) {
        return;
    }
    removalAction.onClick();
    actionEnvironment?.announce(`${removalAction.label}.`);
    window.requestAnimationFrame(() => actionEnvironment?.returnFocus());
  };

  const renderSearchMenuItem = () => {
    if (openInSearchHref) {
      return (
            <Menu.Item
              description="Opens new window"
              openInNewContext
              startAdornment={
                <ActionIcon>
                  <ExternalLink />
                </ActionIcon>
              }
              to={openInSearchHref}
            >
              Open in Search
            </Menu.Item>
          );
    }
    if (onOpenInSearch) {
      return (
            <Menu.Item
              description="Opens new window"
              onClick={openInSearch}
              startAdornment={
                <ActionIcon>
                  <ExternalLink />
                </ActionIcon>
              }
            >
              Open in Search
            </Menu.Item>
          );
    }
    return null;
  };
  const renderSearchButton = () => {
    if (openInSearchHref) {
      return (
        <Button
          appearance="subtle"
          data-tile-control="true"
          hideLabel
          icon={<ExternalLink aria-hidden="true" />}
          label={`Open ${label} in Search`}
          rel="noopener noreferrer"
          target="_blank"
          to={openInSearchHref}
        />
      );
    }
    if (onOpenInSearch) {
      return (
        <Button
          appearance="subtle"
          data-tile-control="true"
          hideLabel
          icon={<ExternalLink aria-hidden="true" />}
          label={`Open ${label} in Search`}
          onClick={onOpenInSearch}
        />
      );
    }
    return null;
  };
  return (
    <>
      {renderSearchButton()}
      <Dropdown
        focusToggleReasons={["escapeKey", "tabKey", "toggleClick"]}
        toggle={
          <Button
            appearance="subtle"
            data-tile-control="true"
            elementRef={toggleRef}
            hideLabel
            icon={<MoreVertical aria-hidden="true" />}
            label={`Actions for ${label}`}
          />
        }
      >
        <Menu>
          <Menu.Heading title>Tile actions</Menu.Heading>
          {removalAction?.ask && (
            <Menu.Item
              onClick={() => removalAction.ask?.(toggleRef.current)}
              startAdornment={<ActionIcon><AskAiIcon size={16} /></ActionIcon>}
            >
              Ask AI about this tile
            </Menu.Item>
          )}
          {renderSearchMenuItem()}
          {searchbaseId && (
            <Menu.Item
              description="Opens new window"
              onClick={openInSearchbase}
              startAdornment={
                <ActionIcon>
                  <Database />
                </ActionIcon>
              }
            >
              Open in Searchbase
            </Menu.Item>
          )}
          {onExpand && (
            <Menu.Item
              onClick={expand}
              startAdornment={
                <ActionIcon>
                  <Maximize2 />
                </ActionIcon>
              }
            >
              Expand visualization
            </Menu.Item>
          )}
          {onConfigure && (
            <Menu.Item
              description={isCustomized ? "Customized" : undefined}
              onClick={configure}
              startAdornment={
                <ActionIcon>
                  <Settings2 />
                </ActionIcon>
              }
            >
              Configure tile
            </Menu.Item>
          )}
          {removalAction && (
            <Menu.Item
              onClick={removeOrHide}
              startAdornment={
                <ActionIcon>
                  {removalAction.kind === "hide" ? <EyeOff /> : <Trash2 />}
                </ActionIcon>
              }
            >
              {removalAction.label}
            </Menu.Item>
          )}
        </Menu>
      </Dropdown>
    </>
  );
};
