import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useGuestSession } from '@/components/GuestSession';
import { useLocale } from '@/components/LocaleProvider';
import { useTheme } from '@/components/ThemeProvider';
import {
  AppHeader,
  Button,
  Chip,
  FoodPhoto,
  IconButton,
  TextField,
} from '@/components/ui';
import type { Diet, FoodArt, PastelTone } from '@/components/ui';
import { copy } from '@/lib/i18n/copy';
import {
  NEW_RECIPE_ID,
  uid,
  type GuestIngredient,
  type GuestRecipe,
} from '@/lib/guest-store';

type DraftIngredient = GuestIngredient & { key: string };
type DraftStep = { key: string; text: string };

const DIETS: Diet[] = ['veg', 'jain', 'egg', 'nonveg', 'vegan'];
const ARTS: FoodArt[] = ['bowl', 'thali', 'roti', 'glass'];
const TONES: PastelTone[] = ['haldi', 'mint', 'sky', 'rose', 'pista', 'peach'];

const IMPORT_SOURCES: GuestRecipe['importSource'][] = ['manual', 'screenshot', 'text', 'url'];

function blankIngredient(): DraftIngredient {
  return { key: uid('ing'), title: '', qty: '' };
}

function blankStep(): DraftStep {
  return { key: uid('step'), text: '' };
}

function parseTags(raw: string): { label: string; tone: PastelTone }[] {
  return raw
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean)
    .map((label, i) => ({
      label,
      tone: TONES[i % TONES.length]!,
    }));
}

function parseImportSource(raw: string | undefined): GuestRecipe['importSource'] {
  if (raw && (IMPORT_SOURCES as string[]).includes(raw)) {
    return raw as GuestRecipe['importSource'];
  }
  return 'manual';
}

function leaveEditor(opts: { isNew: boolean; id: string; from?: string }) {
  // Prefer pop so Import → draft → Back returns to the same Import (no new Untitled).
  if (router.canGoBack()) {
    router.back();
    return;
  }
  if (opts.isNew) {
    router.replace(opts.from === 'import' ? '/import' : '/(tabs)');
    return;
  }
  if (opts.id) {
    router.replace(`/recipe/${opts.id}`);
    return;
  }
  router.replace('/(tabs)');
}

/** Artboard 07 — Recipe editor (create / edit). Never a StubScreen. */
export default function RecipeEditorScreen() {
  const {
    id,
    from,
    source: sourceParam,
  } = useLocalSearchParams<{ id: string; from?: string; source?: string }>();
  const { locale } = useLocale();
  const { colors, type, space, radius } = useTheme();
  const { getRecipe, updateRecipe, createManualRecipe, showToast, ready } = useGuestSession();
  const insets = useSafeAreaInsets();
  const c = copy(locale);
  const hi = locale === 'hi';

  const isNew = id === NEW_RECIPE_ID;
  const importSource = parseImportSource(
    typeof sourceParam === 'string' ? sourceParam : undefined,
  );
  const fromKey = typeof from === 'string' ? from : undefined;

  const recipe = useMemo(
    () => (id && !isNew ? getRecipe(id) : undefined),
    [id, isNew, getRecipe],
  );

  const [title, setTitle] = useState('');
  const [time, setTime] = useState('');
  const [servings, setServings] = useState('');
  const [spice, setSpice] = useState('');
  const [diet, setDiet] = useState<Diet>('veg');
  const [tagsText, setTagsText] = useState('');
  const [art, setArt] = useState<FoodArt>('bowl');
  const [tone, setTone] = useState<PastelTone>('haldi');
  const [ingredients, setIngredients] = useState<DraftIngredient[]>([blankIngredient()]);
  const [steps, setSteps] = useState<DraftStep[]>([blankStep()]);
  const [saving, setSaving] = useState(false);
  const [hydratedKey, setHydratedKey] = useState<string | null>(null);

  useEffect(() => {
    if (isNew) {
      if (hydratedKey === NEW_RECIPE_ID) return;
      setTitle('');
      setTime('');
      setServings('');
      setSpice('');
      setDiet('veg');
      setArt('bowl');
      setTone('haldi');
      setTagsText('');
      setIngredients([blankIngredient()]);
      setSteps([blankStep()]);
      setHydratedKey(NEW_RECIPE_ID);
      return;
    }
    if (!recipe || recipe.id === hydratedKey) return;
    setTitle(hi && recipe.titleHi ? recipe.titleHi : recipe.title);
    setTime(hi && recipe.timeHi ? recipe.timeHi : recipe.time || '');
    setServings(hi && recipe.servingsHi ? recipe.servingsHi : recipe.servings || '');
    setSpice(hi && recipe.spiceHi ? recipe.spiceHi : recipe.spice || '');
    setDiet(recipe.diet);
    setArt(recipe.art);
    setTone(recipe.tone);
    setTagsText(
      recipe.tags
        .map((t) => (hi && t.labelHi ? t.labelHi : t.label))
        .filter(Boolean)
        .join(', '),
    );
    setIngredients(
      recipe.ingredients.length
        ? recipe.ingredients.map((ing) => ({
            key: uid('ing'),
            title: hi && ing.titleHi ? ing.titleHi : ing.title,
            qty: ing.qty,
          }))
        : [blankIngredient()],
    );
    const sourceSteps =
      hi && recipe.stepsHi && recipe.stepsHi.length ? recipe.stepsHi : recipe.steps;
    setSteps(
      sourceSteps.length
        ? sourceSteps.map((text) => ({ key: uid('step'), text }))
        : [blankStep()],
    );
    setHydratedKey(recipe.id);
  }, [recipe, hydratedKey, hi, isNew]);

  if (!ready) {
    return <View style={{ flex: 1, backgroundColor: colors.bg }} />;
  }

  if (!isNew && !recipe) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg, padding: space[5], gap: space[4] }}>
        <AppHeader
          variant="compact"
          title={c.ed.title}
          backLabel={c.back}
          onBack={() => leaveEditor({ isNew: false, id: id || '', from: fromKey })}
        />
        <Text style={[type.body, { color: colors.inkMuted }]}>{c.ed.missing}</Text>
      </View>
    );
  }

  const dietLabels = Object.fromEntries(c.diet.tiles.map((t) => [t.key, t.name])) as Record<
    Diet,
    string
  >;

  const cyclePhoto = () => {
    const artIdx = ARTS.indexOf(art);
    const nextArt = ARTS[(artIdx + 1) % ARTS.length]!;
    const toneIdx = TONES.indexOf(tone);
    const nextTone = TONES[(toneIdx + 1) % TONES.length]!;
    setArt(nextArt);
    setTone(nextTone);
  };

  const buildPatch = () => {
    const cleanedIngredients = ingredients
      .map((ing) => ({
        title: ing.title.trim(),
        qty: ing.qty.trim(),
      }))
      .filter((ing) => ing.title.length > 0);
    const cleanedSteps = steps.map((s) => s.text.trim()).filter(Boolean);
    const cleanedTitle = title.trim() || c.ed.namePlaceholder;
    const tags = parseTags(tagsText);

    if (locale === 'hi') {
      return {
        titleHi: cleanedTitle,
        title: recipe?.title || cleanedTitle,
        timeHi: time.trim(),
        time: recipe?.time || time.trim(),
        servingsHi: servings.trim(),
        servings: recipe?.servings || servings.trim(),
        spiceHi: spice.trim(),
        spice: recipe?.spice || spice.trim(),
        diet,
        art,
        tone,
        tags: tags.map((t) => ({ ...t, labelHi: t.label })),
        ingredients: cleanedIngredients.map((ing) => ({
          title: ing.title,
          titleHi: ing.title,
          qty: ing.qty,
        })),
        stepsHi: cleanedSteps,
        steps: recipe?.steps?.length ? recipe.steps : cleanedSteps,
      };
    }

    return {
      title: cleanedTitle,
      time: time.trim(),
      servings: servings.trim(),
      spice: spice.trim(),
      diet,
      art,
      tone,
      tags,
      ingredients: cleanedIngredients,
      steps: cleanedSteps,
    };
  };

  const save = async () => {
    if (saving) return;
    setSaving(true);
    try {
      const patch = buildPatch();

      if (isNew) {
        const { recipe: created, prompt } = await createManualRecipe(importSource, patch);
        showToast(c.ed.savedToast);
        if (prompt) {
          router.replace(
            `/account-prompt?variant=${prompt}&recipeId=${encodeURIComponent(created.id)}&continue=detail`,
          );
        } else {
          router.replace(`/recipe/${created.id}`);
        }
        return;
      }

      if (!recipe) return;
      await updateRecipe(recipe.id, patch);
      showToast(c.ed.savedToast);
      router.replace(`/recipe/${recipe.id}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <AppHeader
        variant="compact"
        title={c.ed.title}
        backLabel={c.back}
        onBack={() =>
          leaveEditor({ isNew, id: recipe?.id || id || '', from: fromKey })
        }
        actions={
          <Button variant="tonal" size="sm" loading={saving} onPress={() => void save()}>
            {c.ed.save}
          </Button>
        }
      />

      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          paddingHorizontal: space[5],
          paddingTop: space[2],
          paddingBottom: 48 + insets.bottom,
          gap: space[5],
        }}
      >
        <View style={{ borderRadius: radius.xl, overflow: 'hidden', position: 'relative' }}>
          <FoodPhoto art={art} tone={tone} ratio="16/10" radius="xl" alt={title || c.ed.title} />
          <View style={{ position: 'absolute', right: 12, bottom: 12 }}>
            <IconButton
              icon="camera"
              label={c.ed.photo}
              variant="surface"
              onPress={cyclePhoto}
            />
          </View>
        </View>

        <TextField
          label={c.ed.name}
          value={title}
          onChangeText={setTitle}
          placeholder={c.ed.namePlaceholder}
        />

        <View style={{ flexDirection: 'row', gap: 12 }}>
          <View style={{ flex: 1 }}>
            <TextField
              label={c.ed.time}
              value={time}
              onChangeText={setTime}
              placeholder={c.ed.timePlaceholder}
              icon="clock"
            />
          </View>
          <View style={{ flex: 1 }}>
            <TextField
              label={c.ed.serves}
              value={servings}
              onChangeText={setServings}
              placeholder={c.ed.servesPlaceholder}
              icon="users"
              keyboardType="numeric"
            />
          </View>
        </View>

        <TextField
          label={c.ed.spice}
          value={spice}
          onChangeText={setSpice}
          placeholder={c.ed.spicePlaceholder}
          icon="flame"
        />

        <View style={{ gap: space[2] }}>
          <Text style={[type.label, { color: colors.ink, fontWeight: '600' }]}>{c.ed.diet}</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {DIETS.map((d) => (
              <Chip key={d} size="sm" selected={diet === d} onPress={() => setDiet(d)}>
                {dietLabels[d]}
              </Chip>
            ))}
          </View>
        </View>

        <TextField
          label={c.ed.tags}
          value={tagsText}
          onChangeText={setTagsText}
          placeholder={c.ed.tagPlaceholder}
        />

        <View style={{ gap: space[2] }}>
          <Text style={[type.label, { color: colors.ink, fontWeight: '600' }]}>{c.ed.ing}</Text>
          {ingredients.map((ing, index) => (
            <View key={ing.key} style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-start' }}>
              <View style={{ flex: 1 }}>
                <TextField
                  value={ing.title}
                  onChangeText={(text) =>
                    setIngredients((rows) =>
                      rows.map((row, i) => (i === index ? { ...row, title: text } : row)),
                    )
                  }
                  placeholder={c.ed.ingPlaceholder}
                />
              </View>
              <View style={{ width: 96 }}>
                <TextField
                  value={ing.qty}
                  onChangeText={(text) =>
                    setIngredients((rows) =>
                      rows.map((row, i) => (i === index ? { ...row, qty: text } : row)),
                    )
                  }
                  placeholder={c.ed.qtyPlaceholder}
                />
              </View>
              <IconButton
                icon="trash"
                label={c.ed.remove}
                variant="plain"
                size="sm"
                onPress={() =>
                  setIngredients((rows) =>
                    rows.length <= 1 ? [blankIngredient()] : rows.filter((_, i) => i !== index),
                  )
                }
              />
            </View>
          ))}
          <View style={{ alignSelf: 'flex-start' }}>
            <Button
              variant="ghost"
              icon="plus"
              onPress={() => setIngredients((rows) => [...rows, blankIngredient()])}
            >
              {c.ed.addIng}
            </Button>
          </View>
        </View>

        <View style={{ gap: space[2] }}>
          <Text style={[type.label, { color: colors.ink, fontWeight: '600' }]}>{c.ed.steps}</Text>
          {steps.map((step, index) => (
            <View key={step.key} style={{ gap: 8 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Text style={[type.caption, { color: colors.inkMuted, minWidth: 20 }]}>
                  {index + 1}.
                </Text>
                <View style={{ flex: 1 }}>
                  <TextField
                    value={step.text}
                    onChangeText={(text) =>
                      setSteps((rows) =>
                        rows.map((row, i) => (i === index ? { ...row, text } : row)),
                      )
                    }
                    placeholder={c.ed.stepPlaceholder}
                    multiline
                  />
                </View>
                <IconButton
                  icon="trash"
                  label={c.ed.remove}
                  variant="plain"
                  size="sm"
                  onPress={() =>
                    setSteps((rows) =>
                      rows.length <= 1 ? [blankStep()] : rows.filter((_, i) => i !== index),
                    )
                  }
                />
              </View>
            </View>
          ))}
          <View style={{ alignSelf: 'flex-start' }}>
            <Button
              variant="ghost"
              icon="plus"
              onPress={() => setSteps((rows) => [...rows, blankStep()])}
            >
              {c.ed.addStep}
            </Button>
          </View>
        </View>
      </ScrollView>
    </View>
  );
}
