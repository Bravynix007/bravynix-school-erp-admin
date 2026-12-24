import { describe, expect, it } from 'vitest';
import { emptyMessageForm, messageBody, messageFormErrors } from './message-form';

describe('message form', () => {
  it('asks for who gets it, a title and a message, spaces not counting', () => {
    expect(messageFormErrors({ ...emptyMessageForm, title: '  ', body: '\n' })).toEqual({
      audience: 'Choose who gets it.',
      title: 'Write a title.',
      body: 'Write the message.',
    });
    expect(messageFormErrors({ audience: '1', title: 'A', body: 'B' })).toEqual({});
  });

  it('sends the audience as a number and the text without the spaces around it', () => {
    expect(messageBody({ audience: '3', title: ' Maintenance ', body: 'Down on Sunday.\n' })).toEqual({
      audienceType: 3,
      title: 'Maintenance',
      body: 'Down on Sunday.',
    });
  });
});
