import { useId, useState } from 'react';
import type { ChangeEvent } from 'react';
import {
  formatVenezuelanPhone,
  isValidVenezuelanPhone,
  normalizeVenezuelanPhone,
  sanitizeVenezuelanPhoneInput,
  toVenezuelanE164,
} from '@/core/phone';
import { EmergencyFooter } from '@/react/components/EmergencyFooter';
import { EmergencyHeader } from '@/react/components/EmergencyHeader';
import { FormField } from '@/react/components/FormField';
import { Icon } from '@/react/components/Icon';
import { cls } from '@/react/classnames';
import { useScreenNavigation } from '@/react/screens/context';
import { preEmergencyCopy } from '@/react/screens/pre-emergency/copy';
import { EmergencyScreenLayout } from '@/react/screens/layout';
import type { EmergencyScreenProps } from '@/react/screens/types';

export function PreEmergencyScreen(props: EmergencyScreenProps) {
  const { back } = useScreenNavigation();
  const phoneId = useId();
  const permissionId = `${phoneId}-permission`;
  const [digits, setDigits] = useState('');
  const [touched, setTouched] = useState(false);
  const nationalDigits = normalizeVenezuelanPhone(digits);
  const valid = isValidVenezuelanPhone(nationalDigits);
  const invalid = touched && nationalDigits.length > 0 && !valid;

  const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
    setDigits(sanitizeVenezuelanPhoneInput(event.target.value));
  };

  const handleSubmit = () => {
    setTouched(true);

    if (!valid) {
      return;
    }

    const phone = toVenezuelanE164(digits);

    if (phone === null) {
      return;
    }

    props.onSetContactPhone(phone);
    props.onActivate();
  };

  return (
    <EmergencyScreenLayout
      screen="pre-emergency"
      titleId={props.titleId}
      bodyClassName="emergency-panel__body--pre-emergency"
      header={
        <EmergencyHeader
          titleId={props.titleId}
          title={preEmergencyCopy.title}
          onClose={() => props.onClose('close')}
          onBack={back}
        />
      }
      footer={
        <EmergencyFooter
          active={props.active}
          busy={props.busy}
          aborting={props.aborting}
          feedbackVisible={props.feedbackVisible}
          emergencyDisabled={!valid}
          showSimulation={false}
          onActivate={handleSubmit}
          onRequestAbort={props.onRequestAbort}
          onRequestSimulation={props.onRequestSimulation}
        />
      }
    >
      <div className={cls('emergency-pre-emergency')}>
        <section
          role="note"
          aria-labelledby={permissionId}
          className={cls('emergency-pre-emergency__notice')}
        >
          <Icon
            name="map-pin"
            className={cls('emergency-pre-emergency__notice-icon')}
          />
          <p
            id={permissionId}
            className={cls('emergency-pre-emergency__notice-text')}
          >
            {preEmergencyCopy.permissionNotice}
          </p>
        </section>

        <form
          className={cls('emergency-pre-emergency__form')}
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            handleSubmit();
          }}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault();
              handleSubmit();
            }
          }}
        >
          <FormField
            id={phoneId}
            label={preEmergencyCopy.phoneLabel}
            placeholder={preEmergencyCopy.phonePlaceholder}
            error={invalid ? preEmergencyCopy.invalidPhone : undefined}
            valid={valid}
          >
            {({
              id,
              labelId,
              describedBy,
              invalid: fieldInvalid,
              valid: fieldValid,
              placeholder,
            }) => (
              <input
                id={id}
                aria-labelledby={labelId}
                type="tel"
                inputMode="tel"
                autoComplete="tel-national"
                placeholder={placeholder}
                className={cls(
                  'emergency-field__control',
                  'emergency-field__control--prominent',
                  fieldValid && 'emergency-field__control--valid',
                )}
                value={formatVenezuelanPhone(digits)}
                aria-invalid={fieldInvalid}
                aria-describedby={describedBy}
                onChange={handleChange}
                onBlur={() => setTouched(true)}
              />
            )}
          </FormField>
        </form>
      </div>
    </EmergencyScreenLayout>
  );
}
