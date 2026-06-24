import '@testing-library/jest-dom';
import { renderHook, act } from '@testing-library/react';
import { useIsMobile } from '../hooks/useIsMobile';

function mockMatchMedia(matches) {
  const listeners = [];
  const mq = {
    matches,
    addEventListener: jest.fn((event, cb) => listeners.push(cb)),
    removeEventListener: jest.fn((event, cb) => {
      const i = listeners.indexOf(cb);
      if (i !== -1) listeners.splice(i, 1);
    }),
    _trigger: (newMatches) => listeners.forEach(cb => cb({ matches: newMatches })),
  };
  window.matchMedia = jest.fn(() => mq);
  return mq;
}

describe('useIsMobile', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  test('returns true when viewport is mobile-sized', () => {
    mockMatchMedia(true);
    const { result } = renderHook(() => useIsMobile());
    expect(result.current).toBe(true);
  });

  test('returns false when viewport is desktop-sized', () => {
    mockMatchMedia(false);
    const { result } = renderHook(() => useIsMobile());
    expect(result.current).toBe(false);
  });

  test('updates when viewport size changes from desktop to mobile', () => {
    const mq = mockMatchMedia(false);
    const { result } = renderHook(() => useIsMobile());
    expect(result.current).toBe(false);

    act(() => { mq._trigger(true); });
    expect(result.current).toBe(true);
  });

  test('updates when viewport size changes from mobile to desktop', () => {
    const mq = mockMatchMedia(true);
    const { result } = renderHook(() => useIsMobile());
    expect(result.current).toBe(true);

    act(() => { mq._trigger(false); });
    expect(result.current).toBe(false);
  });

  test('removes event listener on unmount', () => {
    const mq = mockMatchMedia(false);
    const { unmount } = renderHook(() => useIsMobile());
    unmount();
    expect(mq.removeEventListener).toHaveBeenCalled();
  });
});
