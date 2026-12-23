import { motion, type HTMLMotionProps } from 'framer-motion';
import { Check, Loader2 } from 'lucide-react';
import React from 'react';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'destructive';
export type ButtonSize = 'sm' | 'md' | 'lg';

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary: 'uv-btn-primary rounded-full shadow-btn hover:brightness-105',
  secondary:
    'rounded-control bg-surface text-ink border border-border-strong hover:bg-surface-2',
  ghost:
    'rounded-control bg-transparent text-ink-muted border border-transparent hover:bg-surface-2 hover:text-ink',
  destructive:
    'rounded-control bg-[#FF4D6D] text-[#2A0410] border border-[#FF4D6D] font-semibold hover:brightness-95',
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: 'h-8 px-3.5 text-xs gap-1.5',
  md: 'h-9 px-4 text-sm gap-2',
  lg: 'h-11 px-5 text-sm gap-2',
};

export interface ButtonProps extends Omit<HTMLMotionProps<'button'>, 'children'> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  success?: boolean;
  children?: React.ReactNode;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  function Button(
    {
      variant = 'primary',
      size = 'md',
      loading = false,
      success = false,
      disabled,
      className = '',
      type = 'button',
      children,
      ...rest
    },
    ref,
  ) {
    const isDisabled = disabled || loading;

    return (
      <motion.button
        ref={ref}
        type={type}
        disabled={isDisabled}
        whileHover={isDisabled ? undefined : { y: -1 }}
        whileTap={isDisabled ? undefined : { scale: 0.97, y: 0 }}
        transition={{ duration: 0.16, ease: 'easeOut' }}
        className={`inline-flex shrink-0 items-center justify-center whitespace-nowrap font-medium transition-[filter,background-color,color,border-color,box-shadow] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-50 ${VARIANT_CLASSES[variant]} ${SIZE_CLASSES[size]} ${className}`}
        {...rest}
      >
        {loading ? (
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
        ) : success ? (
          <Check className="h-4 w-4" aria-hidden="true" />
        ) : null}
        {children}
      </motion.button>
    );
  },
);
