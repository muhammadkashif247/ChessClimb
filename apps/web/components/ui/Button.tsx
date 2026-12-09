import Link from 'next/link';
import type { ComponentProps, ReactNode } from 'react';
import { cx } from './cx';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';

const VARIANT: Record<ButtonVariant, string> = {
  primary: 'btn-primary',
  secondary: '',
  ghost: 'btn-ghost',
  danger: 'btn-danger',
};

type Shared = { variant?: ButtonVariant; block?: boolean; className?: string; children: ReactNode };

type ButtonProps = Shared &
  Omit<ComponentProps<'button'>, 'children' | 'className'> & { href?: undefined; external?: undefined };

type LinkProps = Shared &
  Omit<ComponentProps<typeof Link>, 'children' | 'className' | 'href'> & { href: string; external?: boolean };

export type Props = ButtonProps | LinkProps;

// The one button style. With href it is a link (external opens in a new tab); otherwise a type="button".
export function Button({ variant = 'secondary', block, className, children, ...rest }: Props) {
  const classes = cx('btn', VARIANT[variant], block && 'w-full', className);
  if (rest.href !== undefined) {
    const { href, external, ...linkRest } = rest as LinkProps;
    if (external) {
      return (
        <a href={href} target="_blank" rel="noopener noreferrer" className={classes}>
          {children}
          <span className="sr-only"> (opens in a new tab)</span>
        </a>
      );
    }
    return (
      <Link href={href} className={classes} {...linkRest}>
        {children}
      </Link>
    );
  }
  const { type = 'button', ...buttonRest } = rest as ButtonProps;
  return (
    <button type={type} className={classes} {...buttonRest}>
      {children}
    </button>
  );
}
