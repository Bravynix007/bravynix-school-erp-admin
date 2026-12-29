import { useState } from 'react';
import { TextField, type TextFieldProps } from './text-field';

/**
 * A date field that keeps its own text once shown: `value` is what it opens with. A date typed in part has no value,
 * and writing that empty value back to the field would wipe the parts typed in some browsers, so it would be saved as
 * no date instead of being refused.
 */
export function DateField({
  value,
  ...props
}: Omit<TextFieldProps, 'type' | 'defaultValue'> & { value: string }) {
  const [first] = useState(value);
  return <TextField {...props} type="date" defaultValue={first} />;
}
