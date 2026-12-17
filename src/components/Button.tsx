import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { AudioManager } from '../game/audio/AudioManager';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';

export function Button({
  variant = 'secondary',
  icon,
  children,
  onClick,
  className = '',
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; icon?: ReactNode }) {
  return (
    <button
      type="button"
      data-ui
      className={`btn btn-${variant} ${className}`}
      onClick={(e) => {
        AudioManager.init();
        AudioManager.play('click');
        onClick?.(e);
      }}
      {...rest}
    >
      {icon && <span className="btn-icon">{icon}</span>}
      <span>{children}</span>
    </button>
  );
}
