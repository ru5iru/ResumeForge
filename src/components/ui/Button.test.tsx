import type { MouseEvent, ReactElement } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { Button, type ButtonProps } from './Button';

/** Calls the Button function directly and returns the onMouseDown prop it puts on <button>. */
function mouseDownHandler(props: ButtonProps) {
  const element = Button(props) as ReactElement<{
    onMouseDown: (event: MouseEvent<HTMLButtonElement>) => void;
  }>;
  return element.props.onMouseDown;
}

function fakeEvent() {
  const event = {
    defaultPrevented: false,
    preventDefault: vi.fn(() => {
      event.defaultPrevented = true;
    }),
  };
  return event;
}

describe('Button mouse press (RF-262)', () => {
  it('keeps focus in the field when a submit button is pressed', () => {
    const event = fakeEvent();
    mouseDownHandler({ type: 'submit', children: 'Save' })(
      event as unknown as MouseEvent<HTMLButtonElement>,
    );
    expect(event.preventDefault).toHaveBeenCalledTimes(1);
  });

  it('leaves ordinary buttons alone, so they keep their normal focus behaviour', () => {
    const event = fakeEvent();
    mouseDownHandler({ children: 'Add link' })(event as unknown as MouseEvent<HTMLButtonElement>);
    expect(event.preventDefault).not.toHaveBeenCalled();
  });

  it('still calls a caller-supplied onMouseDown first and respects its decision', () => {
    const order: string[] = [];
    const onMouseDown = vi.fn((e: MouseEvent<HTMLButtonElement>) => {
      order.push('caller');
      e.preventDefault();
    });
    const event = fakeEvent();
    event.preventDefault.mockImplementation(() => {
      order.push('prevent');
      event.defaultPrevented = true;
    });
    mouseDownHandler({ type: 'submit', onMouseDown, children: 'Save' })(
      event as unknown as MouseEvent<HTMLButtonElement>,
    );
    expect(onMouseDown).toHaveBeenCalledTimes(1);
    expect(order).toEqual(['caller', 'prevent']);
    expect(event.preventDefault).toHaveBeenCalledTimes(1);
  });
});
