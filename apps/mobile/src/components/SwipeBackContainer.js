import { useMemo, useRef } from "react";
import { Animated, Dimensions, PanResponder, Platform, StyleSheet, View } from "react-native";

const EDGE_WIDTH = 28;
const SWIPE_THRESHOLD_RATIO = 0.33;
const SWIPE_VELOCITY = 0.45;

export default function SwipeBackContainer({ onBack, enabled = true, children }) {
  const translateX = useRef(new Animated.Value(0)).current;
  const screenWidth = Dimensions.get("window").width;

  const panResponder = useMemo(() => {
    if (!enabled || Platform.OS === "web") {
      return null;
    }

    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: (_, gestureState) =>
        gestureState.dx > 6 && Math.abs(gestureState.dx) > Math.abs(gestureState.dy),
      onPanResponderTerminationRequest: () => false,
      onPanResponderMove: (_, gestureState) => {
        if (gestureState.dx > 0) {
          translateX.setValue(gestureState.dx);
        }
      },
      onPanResponderRelease: (_, gestureState) => {
        const shouldGoBack =
          gestureState.dx > screenWidth * SWIPE_THRESHOLD_RATIO ||
          gestureState.vx > SWIPE_VELOCITY;

        if (shouldGoBack) {
          Animated.timing(translateX, {
            toValue: screenWidth,
            duration: 180,
            useNativeDriver: true
          }).start(() => {
            translateX.setValue(0);
            onBack();
          });
          return;
        }

        Animated.spring(translateX, {
          toValue: 0,
          useNativeDriver: true,
          bounciness: 0
        }).start();
      },
      onPanResponderTerminate: () => {
        Animated.spring(translateX, {
          toValue: 0,
          useNativeDriver: true,
          bounciness: 0
        }).start();
      }
    });
  }, [enabled, onBack, screenWidth, translateX]);

  if (!enabled || Platform.OS === "web") {
    return children;
  }

  return (
    <View style={styles.root}>
      <Animated.View style={[styles.content, { transform: [{ translateX }] }]}>
        {children}
      </Animated.View>
      <View style={styles.edgeZone} {...(panResponder?.panHandlers || {})} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1
  },
  content: {
    flex: 1
  },
  edgeZone: {
    position: "absolute",
    left: 0,
    top: 0,
    bottom: 0,
    width: EDGE_WIDTH,
    zIndex: 20
  }
});
