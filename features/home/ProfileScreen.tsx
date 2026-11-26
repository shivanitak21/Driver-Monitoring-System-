import { useState } from "react";
import { StyleSheet, TextInput, View } from "react-native";
import { router } from "expo-router";

import { Page } from "@/components/layout/Page";
import { DoodleAvatar } from "@/components/people/DoodleAvatar";
import { AppText } from "@/components/ui/AppText";
import { Button } from "@/components/ui/Button";
import { InsetGroup } from "@/components/ui/InsetGroup";
import { typeface } from "@/constants/theme";
import { useLiveApiRefresh } from "@/hooks/useLiveApiRefresh";
import { useTheme } from "@/providers/ThemeProvider";
import { useRideStore } from "@/stores/useRideStore";
import { useSessionStore } from "@/stores/useSessionStore";

export function ProfileScreen() {
  useLiveApiRefresh("guardians");
  const { colors } = useTheme();
  const session = useSessionStore((state) => state.session);
  const clearSession = useSessionStore((state) => state.clearSession);
  const guardians = useRideStore((state) => state.guardians);
  const addGuardian = useRideStore((state) => state.addGuardian);
  const removeGuardian = useRideStore((state) => state.removeGuardian);
  const refreshGuardians = useRideStore((state) => state.refreshGuardians);
  const refreshing = useRideStore((state) => state.refreshing);
  const nameOnAccount = session?.name || "Family member";
  const [phone, setPhone] = useState("");
  const [name, setName] = useState("");
  const [relationship, setRelationship] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const save = () => {
    if (!phone.trim()) {
      setError("Phone is required.");
      return;
    }
    setBusy(true);
    setError("");
    void addGuardian({ name, relationship, phone })
      .then(() => {
        setPhone("");
        setName("");
        setRelationship("");
      })
      .catch((err: Error) => setError(err.message))
      .finally(() => setBusy(false));
  };

  return (
    <Page
      title="Profile"
      subtitle="Your account"
      refreshing={refreshing}
      onRefresh={() => void refreshGuardians()}
    >
      <View style={styles.hero}>
        <DoodleAvatar name={nameOnAccount} size={88} />
        <View style={styles.flex}>
          <AppText variant="title" style={{ fontSize: 24, lineHeight: 30 }} numberOfLines={2}>
            {nameOnAccount}
          </AppText>
          <AppText variant="body" style={{ color: colors.inkMuted }}>
            {session?.phone || "Family member"}
          </AppText>
        </View>
      </View>

      <InsetGroup
        header="Add a guardian"
        footer="They’ll get alerts for your trips. Live video still needs the cab to accept."
      >
        <TextInput
          value={phone}
          placeholder="Phone"
          placeholderTextColor={colors.inkFaint}
          keyboardType="phone-pad"
          onChangeText={setPhone}
          style={[styles.field, { color: colors.ink }]}
        />
        <TextInput
          value={name}
          placeholder="Name (optional)"
          placeholderTextColor={colors.inkFaint}
          onChangeText={setName}
          style={[styles.field, { color: colors.ink }]}
        />
        <TextInput
          value={relationship}
          placeholder="Relationship (optional)"
          placeholderTextColor={colors.inkFaint}
          onChangeText={setRelationship}
          style={[styles.field, { color: colors.ink }]}
        />
      </InsetGroup>
      <View style={styles.actions}>
        <Button label={busy ? "Saving…" : "Add guardian"} onPress={save} disabled={busy} />
        {error ? (
          <AppText variant="caption" style={{ color: colors.danger }}>
            {error}
          </AppText>
        ) : null}
      </View>

      {guardians.length > 0 ? (
        <InsetGroup header="Following you">
          {guardians.map((guardian) => (
            <View key={guardian.id} style={styles.person}>
              <DoodleAvatar name={guardian.name || guardian.phone || "Guardian"} size={44} />
              <View style={styles.flex}>
                <AppText variant="strong">{guardian.name || guardian.phone}</AppText>
                <AppText variant="caption" style={{ color: colors.inkMuted }}>
                  {guardian.status === "pending" ? "Waiting for sign-up" : "Linked"}
                  {guardian.phone ? ` · ${guardian.phone}` : ""}
                </AppText>
              </View>
              <Button
                label="Remove"
                tone="ghost"
                onPress={() => {
                  void removeGuardian(guardian.id).catch((err: Error) => setError(err.message));
                }}
              />
            </View>
          ))}
        </InsetGroup>
      ) : null}

      <View style={styles.actions}>
        <Button label="Settings" tone="ghost" onPress={() => router.push("/settings")} />
        <Button label="Sign out" tone="ghost" onPress={clearSession} />
      </View>
    </Page>
  );
}

const styles = StyleSheet.create({
  hero: { flexDirection: "row", alignItems: "center", gap: 14, marginBottom: 18 },
  flex: { flex: 1, gap: 4 },
  field: {
    minHeight: 48,
    paddingHorizontal: 16,
    fontSize: 17,
    ...typeface("body"),
  },
  actions: { gap: 8, marginTop: 12, marginBottom: 8 },
  person: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 14, paddingVertical: 10 },
});
