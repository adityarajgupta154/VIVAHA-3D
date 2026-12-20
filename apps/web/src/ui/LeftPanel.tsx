import { WorkspaceTabsContent, type WorkspaceTabsContentProps } from './WorkspaceTabsContent';

export interface LeftPanelProps extends WorkspaceTabsContentProps {
  collapsed: boolean;
}

export function LeftPanel({ collapsed, ...tabsProps }: LeftPanelProps): JSX.Element {
  return (
    <aside
      aria-label="Event workspace"
      aria-hidden={collapsed || undefined}
      className={`hidden shrink-0 flex-col border-r border-line bg-surface transition-[width] duration-150 md:flex ${
        collapsed ? 'w-0 overflow-hidden border-r-0' : 'w-[320px]'
      }`}
    >
      {!collapsed && <WorkspaceTabsContent {...tabsProps} />}
    </aside>
  );
}
