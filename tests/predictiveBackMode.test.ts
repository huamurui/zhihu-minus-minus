const mockNativeBack = {
  setTarget: jest.fn(),
  releaseSurface: jest.fn(),
  setSlideEnabled: jest.fn(),
};

jest.mock('expo', () => ({
  requireOptionalNativeModule: () => mockNativeBack,
}));
jest.mock('react-native', () => ({
  Platform: { OS: 'android', Version: 34 },
}));

test('switching back styles updates the native gesture even on the same route', () => {
  const back = jest.requireActual<typeof import('../modules/predictive-back')>(
    '../modules/predictive-back',
  );
  expect(back.supportsSlideBack).toBe(true);
  back.setPredictiveBackTarget('answer', true);
  expect(mockNativeBack.setSlideEnabled).toHaveBeenLastCalledWith(true);
  expect(mockNativeBack.setTarget).toHaveBeenLastCalledWith('answer');
  back.setPredictiveBackTarget('answer', false);
  expect(mockNativeBack.setSlideEnabled).toHaveBeenLastCalledWith(false);
  back.setPredictiveBackTarget(null);
  expect(mockNativeBack.setTarget).toHaveBeenLastCalledWith(null);
});
