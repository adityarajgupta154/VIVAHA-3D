import type { ReactNode } from 'react';

export interface DataColumn<T> {
  key: string;
  header: string;
  numeric?: boolean;
  headerClassName?: string;
  cellClassName?: string;
  render: (row: T) => ReactNode;
}

export interface DataTableProps<T> {
  rows: readonly T[];
  columns: readonly DataColumn<T>[];
  getRowKey: (row: T) => string;
  selectedKey?: string | null;
  onSelectRow?: (row: T) => void;
  caption: string;
  tableFixed?: boolean;
}

export function DataTable<T>({
  rows,
  columns,
  getRowKey,
  selectedKey,
  onSelectRow,
  caption,
  tableFixed = false,
}: DataTableProps<T>): JSX.Element {
  return (
    <div className="overflow-auto">
      <table className={`w-full border-collapse text-left font-ui text-[14px] leading-[22px] text-brown ${tableFixed ? 'table-fixed' : ''}`}>
        <caption className="sr-only">{caption}</caption>
        <thead className="sticky top-0 z-10 bg-ivory">
          <tr className="border-b border-line">
            {columns.map((col) => (
              <th
                key={col.key}
                scope="col"
                className={`h-[44px] px-2.5 text-[14px] font-semibold leading-[20px] text-brown ${
                  col.numeric ? 'text-right tabular-nums' : 'text-left'
                } ${col.headerClassName ?? ''}`}
              >
                {col.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const key = getRowKey(row);
            const selected = selectedKey === key;
            return (
              <tr
                key={key}
                tabIndex={onSelectRow ? 0 : undefined}
                onClick={onSelectRow ? () => onSelectRow(row) : undefined}
                onKeyDown={
                  onSelectRow
                    ? (e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          onSelectRow(row);
                        }
                      }
                    : undefined
                }
                aria-selected={selected || undefined}
                className={`h-[44px] border-b border-line transition-colors duration-150 ${
                  onSelectRow ? 'cursor-pointer' : ''
                } ${
                  selected
                    ? 'border-l-[3px] border-l-maroon bg-blush-wash'
                    : 'hover:bg-ivory'
                }`}
              >
                {columns.map((col) => (
                  <td
                    key={col.key}
                    className={`px-2.5 ${col.numeric ? 'text-right tabular-nums' : ''} ${col.cellClassName ?? ''}`}
                  >
                    {col.render(row)}
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
