import { Asset } from 'expo-asset';
import { File } from 'expo-file-system';
import { useEffect, useState } from 'react';
import {
    Animated,
    FlatList,
    Image,
    Linking,
    Modal,
    Platform,
    Pressable,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import CITY_LIST_ASSET from '../../../villes.txt';
import { getAuthUser, getUserProfile } from '../../services/authStorage';

const categories = [
  { label: 'Électricité', icon: require('../../assets/icones/flaticon-electricite.png') },
  { label: 'Plomberie', icon: require('../../assets/icones/flaticon-plomberie.png') },
  { label: 'Ménage', icon: require('../../assets/icones/flaticon-menage.png') },
  { label: 'Toutes', icon: require('../../assets/icones/flaticon-plus.png') },
];

function parseCities(contents: string): string[] {
  return contents
    .split(/\r?\n/)
    .slice(1)
    .map((row) => row.split('\t')[1]?.trim())
    .filter((city): city is string => Boolean(city));
}

const providers = [
  {
    initials: 'JP',
    name: 'Jean-Paul Électricité',
    category: 'Électricité',
    location: 'Akwa',
    distance: '1,2 km',
    rating: '4,9 (32)',
    jobs: '47 prestations',
    badge: 'Identité vérifiée',
    color: '#39765A',
  },
  {
    initials: 'CP',
    name: 'Clean Pro Douala',
    category: 'Ménage',
    location: 'Bonapriso',
    distance: '1,5 km',
    rating: '4,5 (54)',
    jobs: '120 prestations',
    badge: 'Entreprise',
    color: '#238475',
  },
  {
    initials: 'PB',
    name: 'Plomberie Bassong',
    category: 'Plomberie',
    location: 'Bali',
    distance: '1,8 km',
    rating: '4,8 (25)',
    jobs: '38 prestations',
    badge: 'Identité vérifiée',
    color: '#28647A',
  },
];

export default function HomeTab() {
  const [greetingName, setGreetingName] = useState('');
  const [query, setQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('Toutes');
  const [selectedCity, setSelectedCity] = useState('Douala');
  const [cities, setCities] = useState<string[]>([]);
  const [cityPickerVisible, setCityPickerVisible] = useState(false);
  const [cityQuery, setCityQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [filterSheetVisible, setFilterSheetVisible] = useState(false);
  const [selectedProvider, setSelectedProvider] = useState<(typeof providers)[number] | null>(null);
  const [searchFocusAnimation] = useState(() => new Animated.Value(0));

  useEffect(() => {
    let active = true;

    const loadGreetingName = async () => {
      const [profile, user] = await Promise.all([getUserProfile(), getAuthUser()]);
      const fullName = [profile?.firstName ?? user?.firstName, profile?.lastName ?? user?.lastName]
        .filter(Boolean)
        .join(' ');
      if (active) setGreetingName(fullName);
    };

    void loadGreetingName();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;

    const loadCities = async () => {
      try {
        const [asset] = await Asset.loadAsync(CITY_LIST_ASSET);
        const contents =
          Platform.OS === 'web'
            ? await (await fetch(asset.uri)).text()
            : asset.localUri
              ? await new File(asset.localUri).text()
              : '';
        if (active) setCities(parseCities(contents));
      } catch {
        if (active) setCities([]);
      }
    };

    void loadCities();
    return () => {
      active = false;
    };
  }, []);

  const filteredCities = cities.filter((city) =>
    city.toLocaleLowerCase().includes(cityQuery.trim().toLocaleLowerCase())
  );

  const visibleProviders = providers.filter((provider) => {
    const matchesCategory =
      selectedCategory === 'Toutes' || provider.category === selectedCategory;
    const searchText = `${provider.name} ${provider.category} ${provider.location}`.toLowerCase();
    return matchesCategory && searchText.includes(query.trim().toLowerCase());
  });
  const searchBorderColor = searchFocusAnimation.interpolate({
    inputRange: [0, 1],
    outputRange: ['#D9DEDA', '#105133'],
  });

  const animateSearchFocus = (focused: boolean) => {
    setSearchFocused(focused);
    Animated.timing(searchFocusAnimation, {
      toValue: focused ? 1 : 0,
      duration: 180,
      useNativeDriver: false,
    }).start();
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <View style={styles.header}>
        <View style={styles.headerTop}>
          <Image source={require('../../assets/img/logo.png')} style={styles.logo} />
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ expanded: cityPickerVisible }}
            onPress={() => setCityPickerVisible(true)}
            style={styles.locationButton}
          >
            <Text style={styles.locationText}>{selectedCity}</Text>
            <Image
              source={require('../../assets/icones/flaticon-chevron-down.png')}
              resizeMode="contain"
              style={styles.locationChevron}
            />
          </Pressable>
        </View>
        <Text style={styles.greeting}>
          {greetingName ? `Bonjour ${greetingName} 👋` : 'Bonjour 👋'}
        </Text>
      </View>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.content}>
          <View style={styles.searchRow}>
            <Animated.View style={[styles.searchBox, { borderColor: searchBorderColor }]}>
              <Text style={[styles.searchIcon, searchFocused && styles.searchIconFocused]}>
                ⌕
              </Text>
              <TextInput
                accessibilityLabel="Rechercher un service"
                autoCapitalize="none"
                autoCorrect={false}
                onBlur={() => animateSearchFocus(false)}
                onChangeText={setQuery}
                onFocus={() => animateSearchFocus(true)}
                onSubmitEditing={({ nativeEvent }) => setQuery(nativeEvent.text.trim())}
                placeholder="Quel service recherchez-vous ?"
                placeholderTextColor="#858B87"
                returnKeyType="search"
                style={styles.searchInput}
                value={query}
              />
              {query.length > 0 ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Effacer la recherche"
                  onPress={() => setQuery('')}
                  hitSlop={10}
                  style={styles.clearSearchButton}
                >
                  <Text style={styles.clearSearchIcon}>×</Text>
                </Pressable>
              ) : null}
            </Animated.View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Filtrer par catégorie"
              accessibilityState={{ expanded: filterSheetVisible }}
              onPress={() => setFilterSheetVisible(true)}
              style={({ pressed }) => [styles.filterButton, pressed && styles.filterButtonPressed]}
            >
              <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.filterGlyph}>
                <View style={styles.filterTrack}>
                  <View style={[styles.filterThumb, styles.filterThumbTop]} />
                </View>
                <View style={styles.filterTrack}>
                  <View style={[styles.filterThumb, styles.filterThumbMiddle]} />
                </View>
                <View style={styles.filterTrack}>
                  <View style={[styles.filterThumb, styles.filterThumbBottom]} />
                </View>
              </View>
            </Pressable>
          </View>

          <View style={styles.serviceModes}>
            <Pressable accessibilityRole="button" style={styles.dailyMode}>
              <Text style={styles.dailyTitle}>Services du quotidien</Text>
              <Text numberOfLines={1} style={styles.dailySubtitle}>
                Électricité, plomberie, ménage...
              </Text>
            </Pressable>
            <Pressable accessibilityRole="button" style={styles.expertMode}>
              <Text style={styles.expertTitle}>Experts qualifiés</Text>
              <Text numberOfLines={1} style={styles.expertSubtitle}>
                Architectes, avocats, comptables...
              </Text>
            </Pressable>
          </View>

          <View style={styles.sectionHeading}>
            <Text style={styles.sectionTitle}>Catégories</Text>
            <Pressable onPress={() => setSelectedCategory('Toutes')}>
              <Text style={styles.sectionAction}>Toutes</Text>
            </Pressable>
          </View>

          <View style={styles.categoryRow}>
            {categories.map((category) => {
              const isSelected = selectedCategory === category.label;
              return (
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ selected: isSelected }}
                  key={category.label}
                  onPress={() => setSelectedCategory(category.label)}
                  style={[styles.categoryButton, isSelected && styles.categorySelected]}
                >
                  <Image
                    source={category.icon}
                    resizeMode="contain"
                    style={styles.categoryIcon}
                  />
                  <Text numberOfLines={1} style={styles.categoryLabel}>
                    {category.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          <Pressable
            accessibilityRole="link"
            onPress={() => void Linking.openURL('https://www.flaticon.com/fr/auteurs/catalin-fertu')}
          >
            <Text style={styles.iconAttribution}>
              Flèche vers le bas par Catalin Fertu · Flaticon
            </Text>
          </Pressable>

          <View style={styles.sectionHeading}>
            <Text style={styles.sectionTitle}>Recommandés près de vous</Text>
            <Pressable onPress={() => setSelectedCategory('Toutes')}>
              <Text style={styles.sectionAction}>Voir tout</Text>
            </Pressable>
          </View>

          <View style={styles.providerList}>
            {visibleProviders.map((provider) => (
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ expanded: selectedProvider?.initials === provider.initials }}
                key={provider.initials}
                onPress={() => setSelectedProvider(provider)}
                style={styles.providerCard}
              >
                <View style={[styles.avatar, { backgroundColor: provider.color }]}>
                  <Text style={styles.avatarText}>{provider.initials}</Text>
                </View>
                <View style={styles.providerDetails}>
                  <Text numberOfLines={1} style={styles.providerName}>
                    {provider.name}
                  </Text>
                  <Text numberOfLines={1} style={styles.providerMeta}>
                    <Text style={styles.onlineDot}>● </Text>
                    Disponible · à {provider.distance} · {provider.location}
                  </Text>
                  <Text style={styles.rating}>
                    <Text style={styles.stars}>★★★★★ </Text>
                    {provider.rating} · {provider.jobs}
                  </Text>
                  <View style={styles.badges}>
                    <Text style={styles.recommendedBadge}>✓ Recommandé MÔNA</Text>
                    <Text style={styles.verifiedBadge}>✓ {provider.badge}</Text>
                  </View>
                </View>
              </Pressable>
            ))}
            {visibleProviders.length === 0 && (
              <Text style={styles.emptyState}>Aucun prestataire trouvé pour cette recherche.</Text>
            )}
          </View>
        </View>
      </ScrollView>

      <Modal
        visible={cityPickerVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setCityPickerVisible(false)}
      >
        <View style={styles.cityModalRoot}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Fermer la liste des villes"
            onPress={() => setCityPickerVisible(false)}
            style={[StyleSheet.absoluteFill, styles.cityModalScrim]}
          />
          <View style={styles.citySheet}>
            <View style={styles.sheetHandle} />
            <Text style={styles.sheetTitle}>Choisir une ville</Text>
            <TextInput
              accessibilityLabel="Rechercher une ville"
              onChangeText={setCityQuery}
              placeholder="Rechercher une ville"
              placeholderTextColor="#858B87"
              style={styles.citySearch}
              value={cityQuery}
            />
            <FlatList
              data={filteredCities}
              keyExtractor={(city) => city}
              keyboardShouldPersistTaps="handled"
              ListEmptyComponent={
                <Text style={styles.emptyCities}>Aucune ville trouvée.</Text>
              }
              renderItem={({ item }) => (
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ selected: item === selectedCity }}
                  onPress={() => {
                    setSelectedCity(item);
                    setCityPickerVisible(false);
                    setCityQuery('');
                  }}
                  style={styles.cityOption}
                >
                  <Text style={styles.cityOptionText}>{item}</Text>
                </Pressable>
              )}
            />
          </View>
        </View>
      </Modal>

      <Modal
        visible={filterSheetVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setFilterSheetVisible(false)}
      >
        <View style={styles.cityModalRoot}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Fermer les filtres"
            onPress={() => setFilterSheetVisible(false)}
            style={[StyleSheet.absoluteFill, styles.cityModalScrim]}
          />
          <View style={styles.filterSheet}>
            <View style={styles.sheetHandle} />
            <Text style={styles.sheetTitle}>Filtrer par catégorie</Text>
            {categories.map((category) => {
              const isSelected = selectedCategory === category.label;
              return (
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ selected: isSelected }}
                  key={category.label}
                  onPress={() => {
                    setSelectedCategory(category.label);
                    setFilterSheetVisible(false);
                  }}
                  style={[styles.filterOption, isSelected && styles.filterOptionSelected]}
                >
                  <Text
                    style={[
                      styles.filterOptionText,
                      isSelected && styles.filterOptionTextSelected,
                    ]}
                  >
                    {category.label}
                  </Text>
                  {isSelected ? <Text style={styles.filterCheck}>✓</Text> : null}
                </Pressable>
              );
            })}
          </View>
        </View>
      </Modal>

      <Modal
        visible={selectedProvider !== null}
        transparent
        animationType="slide"
        onRequestClose={() => setSelectedProvider(null)}
      >
        <View style={styles.cityModalRoot}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Fermer le profil du prestataire"
            onPress={() => setSelectedProvider(null)}
            style={[StyleSheet.absoluteFill, styles.cityModalScrim]}
          />
          {selectedProvider ? (
            <View style={styles.providerSheet}>
              <View style={styles.sheetHandle} />
              <View style={styles.providerSheetHeader}>
                <View
                  style={[
                    styles.providerSheetAvatar,
                    { backgroundColor: selectedProvider.color },
                  ]}
                >
                  <Text style={styles.providerSheetInitials}>{selectedProvider.initials}</Text>
                </View>
                <View style={styles.providerSheetIdentity}>
                  <Text style={styles.providerSheetName}>{selectedProvider.name}</Text>
                  <Text style={styles.providerSheetCategory}>{selectedProvider.category}</Text>
                </View>
              </View>
              <View style={styles.providerSheetDivider} />
              <View style={styles.providerSheetFacts}>
                <View style={styles.providerSheetFact}>
                  <Text style={styles.providerSheetLabel}>À proximité</Text>
                  <Text style={styles.providerSheetValue}>
                    {selectedProvider.location} · {selectedProvider.distance}
                  </Text>
                </View>
                <View style={styles.providerSheetFact}>
                  <Text style={styles.providerSheetLabel}>Note moyenne</Text>
                  <Text style={styles.providerSheetValue}>
                    <Text style={styles.stars}>★★★★★ </Text>
                    {selectedProvider.rating}
                  </Text>
                </View>
              </View>
              <Text style={styles.providerSheetJobs}>
                {selectedProvider.jobs} · {selectedProvider.badge}
              </Text>
            </View>
          ) : null}
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  scrollContent: {
    paddingBottom: 20,
  },
  header: {
    backgroundColor: '#105133',
    paddingHorizontal: 10,
    paddingTop: 4,
    paddingBottom: 14,
  },
  headerTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  logo: {
    width: 36,
    height: 36,
    borderRadius: 9,
  },
  locationButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.38)',
    borderRadius: 18,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  locationText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '600',
  },
  locationChevron: {
    width: 12,
    height: 12,
    tintColor: '#FFFFFF',
  },
  greeting: {
    marginTop: 10,
    color: '#FFFFFF',
    fontSize: 19,
    fontWeight: '700',
  },
  content: {
    paddingHorizontal: 10,
    paddingTop: 16,
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  searchBox: {
    height: 50,
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: '#D9DEDA',
    borderRadius: 16,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 14,
    shadowColor: '#10251A',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 2,
  },
  searchIcon: {
    marginRight: 10,
    color: '#777F79',
    fontSize: 24,
    lineHeight: 28,
  },
  searchIconFocused: {
    color: '#105133',
  },
  searchInput: {
    flex: 1,
    color: '#202923',
    fontSize: 15,
    paddingVertical: 0,
  },
  clearSearchButton: {
    width: 26,
    height: 30,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 4,
  },
  clearSearchIcon: {
    color: '#858B87',
    fontSize: 23,
    lineHeight: 26,
  },
  filterButton: {
    width: 50,
    height: 50,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 16,
    backgroundColor: '#105133',
  },
  filterButtonPressed: {
    backgroundColor: '#0B3B24',
    opacity: 0.9,
  },
  filterGlyph: {
    width: 20,
    gap: 4,
  },
  filterTrack: {
    height: 2,
    borderRadius: 1,
    backgroundColor: 'rgba(255,255,255,0.65)',
  },
  filterThumb: {
    position: 'absolute',
    top: -2,
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#FFFFFF',
  },
  filterThumbTop: {
    left: 4,
  },
  filterThumbMiddle: {
    left: 12,
  },
  filterThumbBottom: {
    left: 7,
  },
  serviceModes: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 11,
  },
  dailyMode: {
    flex: 1,
    justifyContent: 'center',
    minHeight: 72,
    borderRadius: 15,
    backgroundColor: '#105133',
    paddingHorizontal: 12,
  },
  dailyTitle: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  dailySubtitle: {
    marginTop: 3,
    color: '#D6E4DC',
    fontSize: 10,
  },
  expertMode: {
    flex: 1,
    justifyContent: 'center',
    minHeight: 72,
    borderWidth: 1,
    borderColor: '#D6C26B',
    borderRadius: 15,
    backgroundColor: '#FBF6E2',
    paddingHorizontal: 12,
  },
  expertTitle: {
    color: '#594F27',
    fontSize: 13,
    fontWeight: '700',
  },
  expertSubtitle: {
    marginTop: 3,
    color: '#746C4F',
    fontSize: 10,
  },
  sectionHeading: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 16,
    marginBottom: 8,
  },
  sectionTitle: {
    color: '#B69D36',
    fontSize: 14,
    fontWeight: '700',
  },
  sectionAction: {
    color: '#285A46',
    fontSize: 12,
    fontWeight: '700',
  },
  categoryRow: {
    flexDirection: 'row',
    gap: 8,
  },
  categoryButton: {
    flex: 1,
    height: 72,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#D9DEDA',
    borderRadius: 14,
    backgroundColor: '#FFFFFF',
  },
  categorySelected: {
    borderColor: '#7FA38F',
    backgroundColor: '#F1F7F3',
  },
  categoryIcon: {
    width: 26,
    height: 26,
    marginBottom: 4,
    tintColor: '#225F47',
  },
  categoryLabel: {
    color: '#333B36',
    fontSize: 10,
    fontWeight: '500',
  },
  iconAttribution: {
    marginTop: 4,
    color: '#87928C',
    fontSize: 9,
    textAlign: 'right',
  },
  providerList: {
    gap: 8,
  },
  providerCard: {
    minHeight: 88,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#D9DEDA',
    borderRadius: 15,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  avatar: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    marginRight: 10,
  },
  avatarText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
  providerDetails: {
    flex: 1,
    minWidth: 0,
  },
  providerName: {
    color: '#202923',
    fontSize: 13,
    fontWeight: '700',
  },
  providerMeta: {
    marginTop: 1,
    color: '#69736D',
    fontSize: 10,
  },
  onlineDot: {
    color: '#3AA66A',
  },
  rating: {
    marginTop: 1,
    color: '#647069',
    fontSize: 10,
  },
  stars: {
    color: '#C6A62A',
    fontSize: 11,
  },
  badges: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 4,
    marginTop: 3,
  },
  recommendedBadge: {
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#C7B45A',
    borderRadius: 10,
    backgroundColor: '#FBF6E2',
    color: '#756626',
    fontSize: 9,
    fontWeight: '600',
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  verifiedBadge: {
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#9BB8A9',
    borderRadius: 10,
    backgroundColor: '#F2F7F4',
    color: '#365D49',
    fontSize: 9,
    fontWeight: '600',
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  emptyState: {
    paddingVertical: 18,
    color: '#69736D',
    fontSize: 13,
    textAlign: 'center',
  },
  cityModalRoot: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  cityModalScrim: {
    backgroundColor: 'rgba(0,0,0,0.42)',
  },
  citySheet: {
    maxHeight: '78%',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 24,
  },
  filterSheet: {
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 28,
  },
  filterOption: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#E4E9E6',
    paddingHorizontal: 8,
  },
  filterOptionSelected: {
    backgroundColor: '#F1F7F3',
  },
  filterOptionText: {
    color: '#29342D',
    fontSize: 14,
  },
  filterOptionTextSelected: {
    color: '#105133',
    fontWeight: '700',
  },
  filterCheck: {
    color: '#105133',
    fontSize: 17,
    fontWeight: '700',
  },
  providerSheet: {
    maxHeight: '55%',
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 30,
    shadowColor: '#10251A',
    shadowOffset: { width: 0, height: -8 },
    shadowOpacity: 0.14,
    shadowRadius: 18,
    elevation: 22,
  },
  providerSheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  providerSheetAvatar: {
    width: 58,
    height: 58,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 16,
  },
  providerSheetInitials: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: '700',
  },
  providerSheetIdentity: {
    flex: 1,
    minWidth: 0,
  },
  providerSheetName: {
    color: '#202923',
    fontSize: 19,
    fontWeight: '700',
  },
  providerSheetCategory: {
    marginTop: 4,
    color: '#527568',
    fontSize: 13,
    fontWeight: '600',
  },
  providerSheetDivider: {
    height: StyleSheet.hairlineWidth,
    marginTop: 20,
    marginBottom: 16,
    backgroundColor: '#E4E9E6',
  },
  providerSheetFacts: {
    flexDirection: 'row',
    gap: 14,
  },
  providerSheetFact: {
    flex: 1,
  },
  providerSheetLabel: {
    color: '#68756E',
    fontSize: 11,
    fontWeight: '500',
  },
  providerSheetValue: {
    marginTop: 5,
    color: '#202923',
    fontSize: 13,
    fontWeight: '600',
  },
  providerSheetJobs: {
    marginTop: 17,
    color: '#68756E',
    fontSize: 12,
  },
  sheetHandle: {
    width: 38,
    height: 4,
    alignSelf: 'center',
    borderRadius: 2,
    backgroundColor: '#D5DBD7',
    marginBottom: 16,
  },
  sheetTitle: {
    marginBottom: 12,
    color: '#202923',
    fontSize: 18,
    fontWeight: '700',
  },
  citySearch: {
    height: 46,
    borderWidth: 1,
    borderColor: '#D9DEDA',
    borderRadius: 12,
    color: '#202923',
    fontSize: 14,
    paddingHorizontal: 12,
    marginBottom: 8,
  },
  cityOption: {
    minHeight: 46,
    justifyContent: 'center',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#E4E9E6',
  },
  cityOptionText: {
    color: '#29342D',
    fontSize: 14,
  },
  emptyCities: {
    paddingVertical: 18,
    color: '#69736D',
    fontSize: 13,
    textAlign: 'center',
  },
});