import { Tabs } from 'expo-router';
import { Image, type ColorValue } from 'react-native';

const icons = {
  accueil: require('../../assets/icones/home.png'),
  favoris: require('../../assets/icones/favorie.png'),
  messages: require('../../assets/icones/message.png'),
  notes: require('../../assets/icones/note.png'),
  profil: require('../../assets/icones/user.png'),
};

function TabIcon({ source, color }: { source: number; color: ColorValue }) {
  return (
    <Image
      source={source}
      resizeMode="contain"
      style={{ width: 24, height: 24, tintColor: color }}
    />
  );
}

export default function TabLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: '#105133',
        tabBarInactiveTintColor: '#777F79',
        tabBarShowLabel: false,
        tabBarItemStyle: { justifyContent: 'center' },
        tabBarStyle: {
          height: 64,
          paddingTop: 0,
          paddingBottom: 0,
          borderTopColor: '#E8ECE9',
          backgroundColor: '#FFFFFF',
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Accueil',
          tabBarIcon: ({ color }) => <TabIcon source={icons.accueil} color={color} />,
        }}
      />
      <Tabs.Screen
        name="favoris"
        options={{
          title: 'Favoris',
          tabBarIcon: ({ color }) => <TabIcon source={icons.favoris} color={color} />,
        }}
      />
      <Tabs.Screen
        name="messages"
        options={{
          title: 'Messages',
          tabBarIcon: ({ color }) => <TabIcon source={icons.messages} color={color} />,
        }}
      />
      <Tabs.Screen
        name="notes"
        options={{
          title: 'Notes',
          tabBarIcon: ({ color }) => <TabIcon source={icons.notes} color={color} />,
        }}
      />
      <Tabs.Screen
        name="profil"
        options={{
          title: 'Profil',
          tabBarIcon: ({ color }) => <TabIcon source={icons.profil} color={color} />,
          tabBarStyle: { display: 'none' },
        }}
      />
    </Tabs>
  );
}