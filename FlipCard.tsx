// FlipCard.tsx — an elegant 3D flip card. Tap to flip between a front and back face.
// The front sits in normal flow (it sets the card's height); the back is absolutely
// positioned over it. Each face hides its backface so only one side is ever visible.

import React, { useRef } from 'react';
import { Pressable, Animated, StyleSheet } from 'react-native';
import * as Haptics from 'expo-haptics';

export default function FlipCard({
  front,
  back,
  style,
}: {
  front: React.ReactNode;
  back: React.ReactNode;
  style?: any;
}) {
  const anim = useRef(new Animated.Value(0)).current;
  const flipped = useRef(false);

  const flip = () => {
    flipped.current = !flipped.current;
    Haptics.selectionAsync().catch(() => {});
    Animated.spring(anim, {
      toValue: flipped.current ? 1 : 0,
      useNativeDriver: true,
      friction: 9,
      tension: 11,
    }).start();
  };

  const frontY = anim.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '180deg'] });
  const backY = anim.interpolate({ inputRange: [0, 1], outputRange: ['180deg', '360deg'] });

  return (
    <Pressable onPress={flip} style={style}>
      <Animated.View style={{ backfaceVisibility: 'hidden', transform: [{ perspective: 1200 }, { rotateY: frontY }] }}>
        {front}
      </Animated.View>
      <Animated.View
        style={[StyleSheet.absoluteFill, { backfaceVisibility: 'hidden', transform: [{ perspective: 1200 }, { rotateY: backY }] }]}
      >
        {back}
      </Animated.View>
    </Pressable>
  );
}
