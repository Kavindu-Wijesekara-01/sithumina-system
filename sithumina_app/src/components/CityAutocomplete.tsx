/**
 * A place field that suggests any village, junction, street or landmark in Sri
 * Lanka. Listed towns appear at once; wider results follow from the server.
 * Typed text can be used as it is.
 */
import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import {
  View,
  TextInput,
  Text,
  TouchableOpacity,
  StyleSheet,
  Keyboard,
  ViewStyle,
  TextStyle,
  Platform,
} from 'react-native';
import { CityEntry, searchCities } from '../data/sri-lanka-cities';
import type { PlaceSuggestion } from '../services/geo-places';
import { locatePlace, rememberPlace, searchPlaces, suggestionPoint } from '../services/places';
import { searchGazetteer } from '../services/gazetteer';

interface CityAutocompleteProps {
  value: string;
  onChangeText: (text: string) => void;
  /** A place was chosen and its position is known. */
  onSelectCity?: (city: CityEntry) => void;
  placeholder?: string;
  inputStyle?: TextStyle;
  containerStyle?: ViewStyle;
  maxSuggestions?: number;
  inlineMode?: boolean;
  /**
   * Typed text is used as it is, found on the map or not (via towns). Without this,
   * text that cannot be found is reported instead.
   */
  onUseTyped?: (text: string, point: [number, number] | null) => void;
}

export default function CityAutocomplete({
  value,
  onChangeText,
  onSelectCity,
  placeholder = 'Village, junction or town',
  inputStyle,
  containerStyle,
  maxSuggestions = 8,
  inlineMode = false,
  onUseTyped,
}: CityAutocompleteProps) {
  // Suggestions open only for text typed here, not for values set by the screen
  const [open, setOpen] = useState(false);
  const [remote, setRemote] = useState<{ query: string; items: PlaceSuggestion[] | null }>({ query: '', items: [] });
  const [notFound, setNotFound] = useState('');
  const session = useRef('');
  const latest = useRef(value);
  latest.current = value;
  const query = value.trim();

  useEffect(() => {
    if (!open || query.length < 2) return;
    let current = true;
    const timer = setTimeout(async () => {
      session.current = session.current || `app-${Date.now()}`;
      const items = await searchPlaces(query, session.current);
      if (current) setRemote({ query, items });
    }, 400);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [open, query]);

  const searching = open && query.length >= 2 && remote.query !== query;

  const suggestions = useMemo<PlaceSuggestion[]>(() => {
    if (!query) return [];
    const wider = remote.query === query ? remote.items || [] : [];
    const out: PlaceSuggestion[] = [...wider];
    // The same place twice: by name and within a few km
    const seen = (s: PlaceSuggestion) =>
      out.some(
        (o) =>
          o.name.toLowerCase() === s.name.toLowerCase() &&
          (typeof o.lat !== 'number' || typeof s.lat !== 'number' || Math.hypot((o.lat - s.lat) * 111, (o.lng! - s.lng!) * 111) < 4),
      );
    // Listed towns carry Sinhala names and spellings; the stored list adds every village and landmark
    const listed = searchCities(query, maxSuggestions).map((c) => ({
      id: `town:${c.name}`, label: c.name, name: c.name, context: c.sinhala, lat: c.lat, lng: c.lng,
    }));
    for (const s of [...listed, ...searchGazetteer(query, maxSuggestions)]) {
      if (!seen(s)) out.push(s);
    }
    // A listed town says which district it is in, taken from the stored list
    for (const town of listed) {
      const stored = searchGazetteer(town.name, 4).find(
        (g) => g.name.toLowerCase() === town.name.toLowerCase() && Math.hypot((g.lat! - town.lat) * 111, (g.lng! - town.lng) * 111) < 8,
      );
      const shown = out.find((o) => o.id === town.id);
      if (stored && shown && !shown.context.includes(stored.context)) shown.context = [shown.context, stored.context].filter(Boolean).join(' · ');
    }
    return out.slice(0, maxSuggestions);
  }, [query, remote, maxSuggestions]);

  // Close dropdown only if in absolute mode when keyboard is dismissed
  useEffect(() => {
    if (inlineMode) return;
    const sub = Keyboard.addListener('keyboardDidHide', () => {
      setTimeout(() => setOpen(false), 200);
    });
    return () => sub.remove();
  }, [inlineMode]);

  const deliver = useCallback(
    (label: string, lat: number, lng: number) => {
      onSelectCity?.({ name: label, sinhala: '', lat, lng, aliases: [] });
    },
    [onSelectCity],
  );

  const handleSelect = useCallback(
    async (s: PlaceSuggestion) => {
      setOpen(false);
      setNotFound('');
      onChangeText(s.label);
      Keyboard.dismiss();
      const point = await suggestionPoint(s, session.current);
      session.current = '';
      if (!point) return;
      rememberPlace(s.label, point);
      deliver(s.label, point.lat, point.lng);
    },
    [onChangeText, deliver],
  );

  const handleUseTyped = useCallback(async () => {
    const typed = latest.current.trim();
    if (!typed) return;
    setOpen(false);
    Keyboard.dismiss();
    const found = await locatePlace(typed);
    if (onUseTyped) onUseTyped(typed, found);
    else if (found) deliver(typed, found[0], found[1]);
    else setNotFound(typed);
  }, [deliver, onUseTyped]);

  return (
    <View style={[styles.container, containerStyle]}>
      <View style={onUseTyped ? styles.typedRow : undefined}>
        <TextInput
          style={[styles.input, onUseTyped && styles.typedInput, inputStyle]}
          value={value}
          onChangeText={(text) => {
            setOpen(true);
            setNotFound('');
            onChangeText(text);
          }}
          onSubmitEditing={onUseTyped ? handleUseTyped : undefined}
          returnKeyType={onUseTyped ? 'done' : undefined}
          // Typed text is looked up as soon as the field is left
          onBlur={() => {
            if (latest.current.trim().length >= 3) void locatePlace(latest.current.trim());
          }}
          placeholder={placeholder}
          placeholderTextColor="#9E9A8F"
          autoCorrect={false}
          autoCapitalize="words"
        />
        {onUseTyped ? (
          <TouchableOpacity
            style={[styles.addBtn, query.length < 2 && styles.addBtnOff]}
            onPress={handleUseTyped}
            disabled={query.length < 2}
            accessibilityRole="button"
            accessibilityLabel="Add typed place"
          >
            <Text style={styles.addBtnText}>Add</Text>
          </TouchableOpacity>
        ) : null}
      </View>

      {open && query.length > 0 && (
        <View style={inlineMode ? styles.dropdownInline : styles.dropdown}>
          {suggestions.map((item, idx) => (
            <React.Fragment key={item.id}>
              {idx > 0 && <Separator />}
              <TouchableOpacity
                style={styles.suggestionItem}
                onPress={() => handleSelect(item)}
                activeOpacity={0.5}
              >
                <View pointerEvents="none" style={styles.suggestionText}>
                  <Text style={styles.suggestionName}>{item.name}</Text>
                  {item.context ? <Text style={styles.suggestionContext}>{item.context}</Text> : null}
                </View>
              </TouchableOpacity>
            </React.Fragment>
          ))}
          {searching ? <Text style={styles.note}>Searching online for more...</Text> : null}
          {!searching && remote.query === query && remote.items === null ? (
            <Text style={styles.note}>Online search is unavailable. Showing places stored on this phone.</Text>
          ) : null}
          {query.length >= (onUseTyped ? 2 : 3) && (
            <>
              <Separator />
              <TouchableOpacity style={styles.suggestionItem} onPress={handleUseTyped} activeOpacity={0.5}>
                <Text style={styles.useTyped}>Use "{query}" as typed</Text>
              </TouchableOpacity>
            </>
          )}
        </View>
      )}
      {notFound ? <Text style={styles.note}>"{notFound}" was not found on the map.</Text> : null}
    </View>
  );
}

function Separator() {
  return <View style={styles.separator} />;
}

const styles = StyleSheet.create({
  container: {
    position: 'relative',
    zIndex: 1000,
  },
  input: {
    backgroundColor: '#F4F2EA',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 14.5,
    color: '#26231B',
    borderWidth: 1,
    borderColor: '#E7E2D0',
  },
  dropdown: {
    position: 'absolute',
    top: '100%',
    left: 0,
    right: 0,
    backgroundColor: '#FFFFFF',
    borderRadius: 10,
    marginTop: 4,
    borderWidth: 1,
    borderColor: '#E7E2D0',
    overflow: 'hidden',
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 3 },
        shadowOpacity: 0.12,
        shadowRadius: 8,
      },
      android: {
        elevation: 6,
      },
    }),
  },
  dropdownInline: {
    backgroundColor: '#FFFFFF',
    borderRadius: 10,
    marginTop: 4,
    marginBottom: 6,
    borderWidth: 1.5,
    borderColor: '#FFC20E',
    overflow: 'hidden',
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.08,
        shadowRadius: 4,
      },
      android: {
        elevation: 3,
      },
    }),
  },
  suggestionItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 11,
  },
  suggestionText: {
    flex: 1,
  },
  suggestionName: {
    fontSize: 14.5,
    color: '#26231B',
    fontWeight: '600',
  },
  suggestionContext: {
    fontSize: 12,
    color: '#6F6A5A',
    marginTop: 2,
  },
  useTyped: {
    flex: 1,
    fontSize: 13,
    fontWeight: '700',
    color: '#26231B',
  },
  note: {
    fontSize: 12,
    color: '#6F6A5A',
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  typedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  typedInput: {
    flex: 1,
  },
  addBtn: {
    backgroundColor: '#26231B',
    borderRadius: 10,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  addBtnOff: {
    opacity: 0.4,
  },
  addBtnText: {
    color: '#FFC20E',
    fontWeight: '800',
    fontSize: 14,
  },
  separator: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: '#E7E2D0',
    marginHorizontal: 10,
  },
});
