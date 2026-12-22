import { Eye, EyeOff } from 'lucide-react';
import {
  useId,
  useState,
  type InputHTMLAttributes,
  type ReactNode,
  type TextareaHTMLAttributes,
} from 'react';
import { useTranslation } from 'react-i18next';
import { cn } from '@/lib/utils';

const FIELD_BASE =
  'w-full rounded-2xl border bg-white/85 text-[15px] text-cocoa-900 shadow-[inset_0_1px_2px_rgba(64,47,37,0.04)] transition placeholder:text-cocoa-400/80 focus:bg-white focus:outline-none focus:ring-4 disabled:cursor-not-allowed disabled:bg-cream-100 disabled:text-cocoa-400';
const FIELD_OK = 'border-cream-300 focus:border-tangerine-400 focus:ring-tangerine-100';
const FIELD_ERROR = 'border-berry-400 focus:border-berry-400 focus:ring-berry-100';

function FieldMessage({
  id,
  error,
  hint,
}: {
  id: string;
  error?: string | null;
  hint?: ReactNode;
}) {
  if (error) {
    return (
      <p id={id} className="mt-1.5 text-[13px] font-semibold text-berry-600" role="alert">
        {error}
      </p>
    );
  }
  if (hint) {
    return (
      <p id={id} className="mt-1.5 text-[13px] leading-relaxed text-cocoa-500">
        {hint}
      </p>
    );
  }
  return null;
}

export interface InputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'size'> {
  label?: ReactNode;
  labelExtra?: ReactNode;
  error?: string | null;
  hint?: ReactNode;
  startIcon?: ReactNode;
  endAdornment?: ReactNode;
  containerClassName?: string;
}

export function Input({
  label,
  labelExtra,
  error,
  hint,
  startIcon,
  endAdornment,
  containerClassName,
  className,
  id,
  dir,
  ...rest
}: InputProps) {
  const autoId = useId();
  const inputId = id ?? autoId;
  const messageId = `${inputId}-message`;
  const hasMessage = Boolean(error || hint);

  return (
    <div className={cn('w-full', containerClassName)}>
      {label || labelExtra ? (
        <div className="mb-1.5 flex items-end justify-between gap-2">
          {label ? (
            <label htmlFor={inputId} className="text-sm font-bold text-cocoa-700">
              {label}
            </label>
          ) : (
            <span />
          )}
          {labelExtra ? <span className="text-[13px]">{labelExtra}</span> : null}
        </div>
      ) : null}

      <div className="relative">
        {startIcon ? (
          <span
            className="pointer-events-none absolute inset-y-0 start-0 flex w-11 items-center justify-center text-cocoa-400 [&>svg]:size-[18px]"
            aria-hidden
          >
            {startIcon}
          </span>
        ) : null}
        <input
          id={inputId}
          dir={dir}
          aria-invalid={error ? true : undefined}
          aria-describedby={hasMessage ? messageId : undefined}
          className={cn(
            FIELD_BASE,
            'h-12 px-4',
            error ? FIELD_ERROR : FIELD_OK,
            startIcon && 'ps-11',
            endAdornment && 'pe-12',
            className,
          )}
          {...rest}
        />
        {endAdornment ? (
          <span className="absolute inset-y-0 end-0 flex items-center pe-1.5">{endAdornment}</span>
        ) : null}
      </div>

      <FieldMessage id={messageId} error={error} hint={hint} />
    </div>
  );
}

export interface PasswordInputProps extends Omit<InputProps, 'type' | 'endAdornment'> {}

export function PasswordInput(props: PasswordInputProps) {
  const { t } = useTranslation();
  const [visible, setVisible] = useState(false);
  return (
    <Input
      {...props}
      type={visible ? 'text' : 'password'}
      endAdornment={
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          className="grid size-9 place-items-center rounded-xl text-cocoa-400 transition hover:bg-cream-100 hover:text-cocoa-700"
          aria-label={visible ? t('auth.hidePassword') : t('auth.showPassword')}
          aria-pressed={visible}
          tabIndex={-1}
        >
          {visible ? <EyeOff className="size-[18px]" aria-hidden /> : <Eye className="size-[18px]" aria-hidden />}
        </button>
      }
    />
  );
}

export interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: ReactNode;
  labelExtra?: ReactNode;
  error?: string | null;
  hint?: ReactNode;
  containerClassName?: string;
}

export function Textarea({
  label,
  labelExtra,
  error,
  hint,
  containerClassName,
  className,
  id,
  rows = 4,
  ...rest
}: TextareaProps) {
  const autoId = useId();
  const inputId = id ?? autoId;
  const messageId = `${inputId}-message`;
  const hasMessage = Boolean(error || hint);

  return (
    <div className={cn('w-full', containerClassName)}>
      {label || labelExtra ? (
        <div className="mb-1.5 flex items-end justify-between gap-2">
          {label ? (
            <label htmlFor={inputId} className="text-sm font-bold text-cocoa-700">
              {label}
            </label>
          ) : (
            <span />
          )}
          {labelExtra ? <span className="text-[13px] text-cocoa-500">{labelExtra}</span> : null}
        </div>
      ) : null}
      <textarea
        id={inputId}
        rows={rows}
        aria-invalid={error ? true : undefined}
        aria-describedby={hasMessage ? messageId : undefined}
        className={cn(
          FIELD_BASE,
          'resize-y px-4 py-3 leading-relaxed',
          error ? FIELD_ERROR : FIELD_OK,
          className,
        )}
        {...rest}
      />
      <FieldMessage id={messageId} error={error} hint={hint} />
    </div>
  );
}
