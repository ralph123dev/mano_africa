import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

type TabPageProps = {
  title: string;
  description: string;
};

export default function TabPage({ title, description }: TabPageProps) {
  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <View style={styles.container}>
        <Text style={styles.brand}>Môna Africa</Text>
        <Text accessibilityRole="header" style={styles.title}>
          {title}
        </Text>
        <Text style={styles.description}>{description}</Text>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  container: {
    flex: 1,
    paddingHorizontal: 24,
    paddingTop: 22,
  },
  brand: {
    color: '#105133',
    fontSize: 16,
    fontWeight: '700',
  },
  title: {
    marginTop: 42,
    color: '#17221B',
    fontSize: 28,
    fontWeight: '700',
  },
  description: {
    marginTop: 8,
    color: '#68726B',
    fontSize: 15,
    lineHeight: 22,
  },
});