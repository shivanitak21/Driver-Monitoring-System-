import { useMemo, useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { AppText } from "@/components/ui/AppText";
import { Button } from "@/components/ui/Button";
import { InsetGroup } from "@/components/ui/InsetGroup";
import { ChevronRight } from "@/components/ui/icons";
import { typeface } from "@/constants/theme";
import { useTheme } from "@/providers/ThemeProvider";
import { ApiError } from "@/services/api/http";
import { services } from "@/services/createServices";
import { useSessionStore } from "@/stores/useSessionStore";
import type { AccountRole } from "@/types/domain";

type Step = "role" | "phone" | "code";

const ROLES: { id: AccountRole; title: string; body: string }[] = [
  {
    id: "passenger",
    title: "Passenger",
    body: "Scan the cab QR and start your trip.",
  },
  {
    id: "guardian",
    title: "Guardian",
    body: "Follow the trips of people who added your number.",
  },
];

export function SignInScreen() {
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const setSession = useSessionStore((state) => state.setSession);
  const [step, setStep] = useState<Step>("role");
  const [role, setRole] = useState<AccountRole | null>(null);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [conflict, setConflict] = useState(false);

  const styles = useMemo(
    () =>
      StyleSheet.create({
        fill: {
          flex: 1,
          backgroundColor: colors.bg,
          paddingTop: insets.top + 12,
          paddingBottom: insets.bottom + 12,
        },
        scroll: { paddingHorizontal: 16, paddingBottom: 28 },
        hero: { gap: 6, marginBottom: 22, paddingHorizontal: 4 },
        row: {
          minHeight: 64,
          paddingHorizontal: 16,
          paddingVertical: 12,
          flexDirection: "row",
          alignItems: "center",
          gap: 12,
        },
        rowText: { flex: 1, gap: 2 },
        field: {
          minHeight: 48,
          paddingHorizontal: 16,
          color: colors.ink,
          fontSize: 17,
          ...typeface("body"),
        },
        code: {
          fontSize: 28,
          letterSpacing: 8,
          textAlign: "center",
        },
        actions: { gap: 10, marginTop: 8 },
      }),
    [colors, insets.bottom, insets.top],
  );

  const choose = (next: AccountRole) => {
    setRole(next);
    setError("");
    setConflict(false);
    setStep("phone");
  };

  const sendCode = async () => {
    if (!services.api || !role) return;
    const trimmed = phone.trim();
    if (trimmed.replace(/\D/g, "").length < 10) {
      setError("Enter a mobile number.");
      return;
    }
    setBusy(true);
    setError("");
    setConflict(false);
    try {
      const otp = await services.api.requestOtp(trimmed, name.trim(), role);
      setPhone(otp.phone || trimmed);
      if (otp.code) setCode(otp.code);
      setStep("code");
    } catch (err) {
      setError(messageFor(err));
    } finally {
      setBusy(false);
    }
  };

  const verify = async () => {
    if (!services.api || !role) return;
    if (code.trim().length < 4) {
      setError("Enter the 6-digit code.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const session = await services.api.createSession(phone.trim(), code.trim());
      setSession({
        token: session.token,
        expiresAt: session.expiresAt,
        personId: session.personId,
        role: session.role,
        name: session.name,
        phone: session.phone,
      });
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        setConflict(true);
        setError(err.detail || "This number is registered with the other role.");
      } else {
        setError(messageFor(err));
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.fill}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <View style={styles.hero}>
          <AppText variant="display">
            {step === "role" ? "Who are you?" : step === "phone" ? "Your number" : "Enter the code"}
          </AppText>
          <AppText variant="body">
            {step === "role"
              ? "Pick the role this phone number will keep."
              : step === "phone"
                ? `Signing in as ${role === "guardian" ? "Guardian" : "Passenger"}.`
                : "Enter the 6-digit code from the message."}
          </AppText>
        </View>

        {step === "role" ? (
          <InsetGroup footer="This number will be registered with this role.">
            {ROLES.map((item) => (
              <Pressable
                key={item.id}
                onPress={() => choose(item.id)}
                accessibilityRole="button"
                style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.bgSoft }]}
              >
                <View style={styles.rowText}>
                  <AppText variant="strong">{item.title}</AppText>
                  <AppText variant="caption">{item.body}</AppText>
                </View>
                <ChevronRight size={16} color={colors.inkFaint} strokeWidth={2} />
              </Pressable>
            ))}
          </InsetGroup>
        ) : null}

        {step === "phone" ? (
          <>
            <InsetGroup
              footer={
                role === "guardian"
                  ? "Passengers who added this number will be linked automatically."
                  : "On a desk server the code comes back in the app."
              }
            >
              <TextInput
                value={name}
                onChangeText={setName}
                placeholder="Name"
                placeholderTextColor={colors.inkFaint}
                autoCapitalize="words"
                style={styles.field}
              />
              <TextInput
                value={phone}
                onChangeText={setPhone}
                placeholder="Phone"
                placeholderTextColor={colors.inkFaint}
                keyboardType="phone-pad"
                autoComplete="tel"
                style={styles.field}
              />
            </InsetGroup>
            <View style={styles.actions}>
              <Button label={busy ? "Sending…" : "Send code"} disabled={busy} onPress={() => void sendCode()} />
              <Button label="Back" tone="ghost" onPress={() => setStep("role")} />
            </View>
          </>
        ) : null}

        {step === "code" ? (
          <>
            <InsetGroup>
              <TextInput
                value={code}
                onChangeText={setCode}
                placeholder="000000"
                placeholderTextColor={colors.inkFaint}
                keyboardType="number-pad"
                maxLength={6}
                style={[styles.field, styles.code]}
              />
            </InsetGroup>
            <View style={styles.actions}>
              <Button label={busy ? "Checking…" : "Verify"} disabled={busy} onPress={() => void verify()} />
              <Button
                label="Send again"
                tone="ghost"
                disabled={busy}
                onPress={() => {
                  setStep("phone");
                  void sendCode();
                }}
              />
            </View>
          </>
        ) : null}

        {error ? (
          <AppText variant="caption" style={{ color: colors.dangerSoft }}>
            {error}
          </AppText>
        ) : null}

        {conflict ? (
          <Button
            label="Choose a different role"
            tone="ghost"
            onPress={() => {
              setConflict(false);
              setError("");
              setCode("");
              setStep("role");
            }}
          />
        ) : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function messageFor(error: unknown): string {
  if (error instanceof ApiError) return error.detail || error.message;
  if (error instanceof Error) return error.message;
  return "Something went wrong.";
}
