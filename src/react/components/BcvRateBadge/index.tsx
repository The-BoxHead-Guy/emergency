import { cls } from '@/react/classnames';
import { BcvOfficialMark } from '@/react/components/icons/bcv-official-mark';

export type BcvRateBadgeVariant = 'default' | 'compact';

export interface BcvRateBadgeProps {
  readonly rateLabel: string;
  readonly quotedAtLabel: string;
  readonly quotedAtIso?: string;
  readonly label?: string;
  readonly variant?: BcvRateBadgeVariant;
}

function labelNamesSource(label: string | undefined): boolean {
  return label !== undefined && /bcv|banco central/i.test(label);
}

export function BcvRateBadge({
  rateLabel,
  quotedAtLabel,
  quotedAtIso,
  label,
  variant = 'default',
}: BcvRateBadgeProps) {
  if (rateLabel.trim() === '') {
    return null;
  }

  return (
    <div
      className={cls(
        'emergency-bcv-rate',
        variant === 'compact' && 'emergency-bcv-rate--compact',
      )}
      data-variant={variant}
    >
      <BcvOfficialMark
        className={cls('emergency-bcv-rate__logo')}
        decorative={labelNamesSource(label)}
      />
      <div className={cls('emergency-bcv-rate__body')}>
        {label !== undefined && label.trim() !== '' ? (
          <span className={cls('emergency-bcv-rate__label')}>{label}</span>
        ) : null}
        <span className={cls('emergency-bcv-rate__rate')}>Bs. {rateLabel}</span>
        {quotedAtLabel.trim() !== '' ? (
          <time
            className={cls('emergency-bcv-rate__time')}
            dateTime={quotedAtIso}
          >
            {quotedAtLabel}
          </time>
        ) : null}
      </div>
    </div>
  );
}
