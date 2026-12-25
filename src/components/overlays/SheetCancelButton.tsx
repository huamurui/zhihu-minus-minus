import { StyleSheet } from 'react-native';
import { BouncyButton } from '@/components/BouncyButton';
import { Text, View } from '@/components/Themed';
import { useColorScheme } from '@/components/useColorScheme';
import Colors from '@/constants/Colors';

/** 弹窗最下面的「取消」。放在滚动区外面，内容多到要滚动时也一直看得到。 */
export function SheetCancelButton({ onPress }: { onPress: () => void }) {
  const colorScheme = useColorScheme();
  return (
    <View style={styles.footer}>
      <BouncyButton
        accessibilityRole="button"
        accessibilityLabel="取消"
        onPress={onPress}
        style={[
          styles.cancel,
          { backgroundColor: Colors[colorScheme].backgroundTertiary },
        ]}
      >
        <Text style={styles.label}>取消</Text>
      </BouncyButton>
    </View>
  );
}

const styles = StyleSheet.create({
  footer: {
    width: '100%',
    paddingHorizontal: 20,
    paddingTop: 8,
    backgroundColor: 'transparent',
  },
  cancel: {
    minHeight: 48,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    fontSize: 16,
    lineHeight: 22,
    fontWeight: '500',
  },
});
