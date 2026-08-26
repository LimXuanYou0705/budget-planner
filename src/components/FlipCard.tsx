// A 3D flip card: tap to turn between a front and a back face. The front sits
// in normal flow (it sets the card's height); the back is absolutely positioned
// over it. Each face hides its backface so only one side is ever visible.
//
// The rotation is a Reanimated shared value, so the whole turn runs on the UI
// thread — it stays smooth even while React is busy re-rendering the screen.

import React, { memo } from 'react';
import { Pressable, StyleSheet } from 'react-native';
import Reanimated, { useSharedValue, useAnimatedStyle, withTiming, interpolate, Easing } from 'react-native-reanimated';
import { tick } from '../lib/format';

type Props = { front: React.ReactNode; back: React.ReactNode; style?: any };

const DURATION = 420;

const FlipCard = memo(function FlipCard({ front, back, style }: Props) {
  const progress = useSharedValue(0); // 0 = front showing, 1 = back showing

  const flip = () => {
    tick();
    progress.value = withTiming(progress.value > 0.5 ? 0 : 1, { duration: DURATION, easing: Easing.inOut(Easing.cubic) });
  };

  const frontStyle = useAnimatedStyle(() => ({
    transform: [{ perspective: 1200 }, { rotateY: `${interpolate(progress.value, [0, 1], [0, 180])}deg` }],
  }));
  const backStyle = useAnimatedStyle(() => ({
    transform: [{ perspective: 1200 }, { rotateY: `${interpolate(progress.value, [0, 1], [180, 360])}deg` }],
  }));

  return (
    <Pressable onPress={flip} style={style}>
      <Reanimated.View style={[faceStyle.face, frontStyle]}>{front}</Reanimated.View>
      <Reanimated.View style={[StyleSheet.absoluteFill, faceStyle.face, backStyle]}>{back}</Reanimated.View>
    </Pressable>
  );
});

const faceStyle = StyleSheet.create({ face: { backfaceVisibility: 'hidden' } });

export { FlipCard };
