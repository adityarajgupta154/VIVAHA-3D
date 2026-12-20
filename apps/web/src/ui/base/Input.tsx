import { useId, type InputHTMLAttributes } from 'react';
import { SearchIcon } from '../icons';

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  hideLabel?: boolean;
  error?: string;
  withSearchIcon?: boolean;
}

export function Input({
  label,
  hideLabel = false,
  error,
  withSearchIcon = false,
  className = '',
  id,
  ...rest
}: InputProps): JSX.Element {
  const autoId = useId();
  const inputId = id ?? autoId;
  const errorId = error ? `${inputId}-error` : undefined;

  return (
    <div className="flex flex-col gap-1.5">
      <label
        htmlFor={inputId}
        className={hideLabel ? 'sr-only' : 'font-ui text-[14px] font-semibold leading-[20px] text-brown'}
      >
        {label}
      </label>
      <div className="relative">
        {withSearchIcon && (
          <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-3">
            <SearchIcon size={20} />
          </span>
        )}
        <input
          id={inputId}
          aria-invalid={error ? true : undefined}
          aria-describedby={errorId}
          className={`h-[44px] w-full rounded-sm border bg-white text-[14px] leading-[22px] text-brown placeholder:text-ink-3 transition-colors duration-150 hover:bg-ivory focus:border-maroon ${
            error ? 'border-danger' : 'border-line-strong'
          } ${withSearchIcon ? 'pl-10 pr-3' : 'px-3'} ${className}`}
          {...rest}
        />
      </div>
      {error && (
        <p id={errorId} role="alert" className="text-[14px] leading-[22px] text-danger">
          {error}
        </p>
      )}
    </div>
  );
}

export function SearchInput(props: Omit<InputProps, 'withSearchIcon'>): JSX.Element {
  return <Input {...props} type="search" withSearchIcon />;
}
