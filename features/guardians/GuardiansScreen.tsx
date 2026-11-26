import { useMemo, useState } from "react";
import { StyleSheet, Switch, TextInput, View } from "react-native";
import { Settings } from "@/components/ui/icons";
import { router } from "expo-router";

import { Page } from "@/components/layout/Page";
import { ApiStatusBanner } from "@/components/system/ApiStatusBanner";
import { AppText } from "@/components/ui/AppText";
import { Button, IconButton } from "@/components/ui/Button";
import { InsetGroup } from "@/components/ui/InsetGroup";
import { ScreenState } from "@/components/ui/ScreenState";
import { typeface } from "@/constants/theme";
import { timeAgo } from "@/constants/format";
import { useLiveApiRefresh } from "@/hooks/useLiveApiRefresh";
import { useTheme } from "@/providers/ThemeProvider";
import { useRideStore } from "@/stores/useRideStore";
import { useSessionStore } from "@/stores/useSessionStore";

export function GuardiansScreen() {
  useLiveApiRefresh("guardians");
  const role = useSessionStore((state) => state.session?.role);
  const guardians = useRideStore((state) => state.guardians);
  const passengers = useRideStore((state) => state.passengers);
  const notices = useRideStore((state) => state.notices);
  const updateGuardian = useRideStore((state) => state.updateGuardian);
  const addGuardian = useRideStore((state) => state.addGuardian);
  const removeGuardian = useRideStore((state) => state.removeGuardian);
  const leavePassenger = useRideStore((state) => state.leavePassenger);
  const shareTrip = useRideStore((state) => state.shareTrip);
  const shareLink = useRideStore((state) => state.shareLink);
  const tripId = useRideStore((state) => state.tripId);
  const liveMode = useRideStore((state) => state.liveMode);
  const refreshing = useRideStore((state) => state.refreshing);
  const refreshAll = useRideStore((state) => state.refreshAll);
  const refreshGuardians = useRideStore((state) => state.refreshGuardians);
  const refreshNotices = useRideStore((state) => state.refreshNotices);
  const connectionError = useRideStore((state) => state.connectionError);
  const { colors } = useTheme();
  const [name, setName] = useState("");
  const [relationship, setRelationship] = useState("");
  const [phone, setPhone] = useState("");
  const [formError, setFormError] = useState("");
  const [invite, setInvite] = useState(false);
  const [busy, setBusy] = useState(false);
  const guardianRole = role === "guardian";

  const styles = useMemo(
    () =>
      StyleSheet.create({
        summary: { gap: 12, marginBottom: 14, padding: 16 },
        profile: {
          flexDirection: "row",
          alignItems: "center",
          gap: 12,
          padding: 14,
        },
        avatar: {
          width: 48,
          height: 48,
          borderRadius: 24,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: colors.bgSoft,
        },
        flex: { flex: 1, gap: 3 },
        flags: { marginTop: 8, gap: 6 },
        invite: { marginTop: 12 },
        form: { marginTop: 12, gap: 10, padding: 14 },
        notices: { marginTop: 22, gap: 10 },
        notice: { padding: 14, gap: 4 },
        cardGap: { marginBottom: 10 },
        badge: {
          alignSelf: "flex-start",
          marginTop: 4,
          paddingHorizontal: 8,
          paddingVertical: 3,
          borderRadius: 999,
          backgroundColor: colors.bgSoft,
        },
      }),
    [colors],
  );

  const onRefresh = () => {
    if (!liveMode) return;
    void Promise.all([refreshGuardians(), refreshNotices()]);
  };

  return (
    <Page
      title={guardianRole ? "Family" : "Guardians"}
      back={!guardianRole}
      subtitle={
        guardianRole
          ? passengers.length
            ? `Linked to ${passengers.length} by your phone number`
            : "People who added your number"
          : `${guardians.length} following your trips`
      }
      refreshing={refreshing}
      onRefresh={liveMode ? onRefresh : undefined}
      action={
        <IconButton
          testID="open-settings"
          label="Settings"
          onPress={() => router.push("/settings")}
          glass={false}
        >
          <Settings size={18} color={colors.ink} strokeWidth={1.75} />
        </IconButton>
      }
    >
      <View style={{ marginBottom: 10 }}>
        <ApiStatusBanner onRetry={() => void refreshAll()} />
      </View>

      {!guardianRole && tripId ? (
        <InsetGroup header="Share" footer={shareLink || "No share link yet"}>
          <View style={styles.summary}>
            <Button
              testID="refresh-share"
              label={busy ? "Refreshing…" : "Refresh link"}
              tone="ghost"
              onPress={() => {
                setBusy(true);
                void shareTrip()
                  .catch((error: Error) => setFormError(error.message))
                  .finally(() => setBusy(false));
              }}
            />
          </View>
        </InsetGroup>
      ) : null}

      {connectionError ? (
        <AppText variant="caption" style={{ color: colors.dangerSoft, marginBottom: 8 }}>
          {connectionError}
        </AppText>
      ) : null}

      {guardianRole ? (
        passengers.length === 0 ? (
          <ScreenState
            kind="empty"
            title="No passengers yet"
            body="When someone adds this number, they show up here after you sign in."
          />
        ) : (
          <InsetGroup header="Linked by your number">
          {passengers.map((person) => (
            <View key={person.id} style={styles.profile}>
              <View style={styles.avatar}>
                <AppText variant="strong">{initials(person.name)}</AppText>
              </View>
              <View style={styles.flex}>
                <AppText variant="strong">{person.name}</AppText>
                <AppText variant="caption">
                  {[person.relationship, person.phone].filter(Boolean).join(" · ") || "Passenger"}
                </AppText>
              </View>
              <Button
                label="Leave"
                tone="ghost"
                onPress={() => {
                  void leavePassenger(person.id).catch((error: Error) => setFormError(error.message));
                }}
              />
            </View>
          ))}
          </InsetGroup>
        )
      ) : guardians.length === 0 ? (
        <ScreenState
          kind="empty"
          title="No guardians yet"
          body="Add someone who should follow your trips. They’ll get alerts. Live video still needs the cab to accept."
        />
      ) : (
        <InsetGroup header="People who follow you" footer="They’ll get alerts for your trips. Live video still needs the cab to accept.">
        {guardians.map((guardian) => {
          const pending = guardian.status === "pending";
          return (
            <View key={guardian.id}>
              <View style={styles.profile}>
                <View style={styles.avatar}>
                  <AppText variant="strong" style={{ color: colors.ink }}>
                    {initials(guardian.name)}
                  </AppText>
                </View>
                <View style={styles.flex}>
                  <AppText variant="strong">{guardian.name}</AppText>
                  <AppText variant="caption">
                    {guardian.relationship || "Guardian"}
                    {guardian.phone ? ` · ${guardian.phone}` : ""}
                  </AppText>
                  <View style={styles.badge}>
                    <AppText variant="caption" style={{ color: pending ? colors.amber : colors.ink }}>
                      {pending ? "Waiting for sign-up" : "Linked"}
                    </AppText>
                  </View>
                  {guardian.lastNotifiedAt ? (
                    <AppText variant="caption" style={{ color: colors.inkFaint }}>
                      Last notified {timeAgo(guardian.lastNotifiedAt)}
                    </AppText>
                  ) : null}
                  <View style={styles.flags}>
                    <Flag
                      label="Alerts"
                      value={guardian.notify !== false}
                      onChange={(value) => {
                        void updateGuardian(guardian.id, { notify: value }).catch((error: Error) =>
                          setFormError(error.message),
                        );
                      }}
                    />
                    <Flag
                      label="Live video"
                      value={guardian.watch !== false}
                      onChange={(value) => {
                        void updateGuardian(guardian.id, { watch: value }).catch((error: Error) =>
                          setFormError(error.message),
                        );
                      }}
                    />
                    <Flag
                      label="Talk"
                      value={guardian.talk !== false}
                      onChange={(value) => {
                        void updateGuardian(guardian.id, { talk: value }).catch((error: Error) =>
                          setFormError(error.message),
                        );
                      }}
                    />
                  </View>
                  <AppText
                    variant="caption"
                    style={{ color: colors.danger, marginTop: 6 }}
                    onPress={() => {
                      void removeGuardian(guardian.id).catch((error: Error) => setFormError(error.message));
                    }}
                  >
                    Remove
                  </AppText>
                </View>
              </View>
            </View>
          );
        })}
        </InsetGroup>
      )}

      {formError ? (
        <AppText variant="caption" style={{ color: colors.dangerSoft, marginTop: 8 }}>
          {formError}
        </AppText>
      ) : null}

      {!guardianRole ? (
        <View style={styles.invite}>
          <Button label={invite ? "Close" : "Add guardian"} tone="ghost" onPress={() => setInvite((open) => !open)} />
        </View>
      ) : null}

      {!guardianRole && invite ? (
        <>
          <InsetGroup header="New guardian" footer="They’ll get alerts for your trips. Live video still needs the cab to accept.">
            <Field value={phone} placeholder="Phone" onChangeText={setPhone} testID="guardian-phone" />
            <Field value={name} placeholder="Name (optional)" onChangeText={setName} testID="guardian-name" />
            <Field value={relationship} placeholder="Relationship (optional)" onChangeText={setRelationship} />
          </InsetGroup>
          <Button
            testID="add-guardian"
            label={busy ? "Saving…" : "Save"}
            onPress={() => {
              if (!phone.trim()) {
                setFormError("Phone is required.");
                return;
              }
              setBusy(true);
              setFormError("");
              void addGuardian({ name, relationship, phone })
                .then(() => {
                  setName("");
                  setRelationship("");
                  setPhone("");
                  setInvite(false);
                })
                .catch((error: Error) => setFormError(error.message))
                .finally(() => setBusy(false));
            }}
          />
        </>
      ) : null}

      {notices.length === 0 ? (
        <ScreenState
          kind="empty"
          title="No notices yet"
          body={
            liveMode
              ? "SOS and share actions write notices for this trip."
              : "Notices stay on this phone."
          }
        />
      ) : (
        <InsetGroup header="Notices">
          {notices.map((notice) => (
            <View key={notice.id} style={styles.notice}>
              <AppText variant="strong">{notice.title}</AppText>
              <AppText variant="caption">{notice.body}</AppText>
              <AppText variant="caption" style={{ color: colors.inkFaint }}>
                {timeAgo(notice.at)} · {notice.guardianNames.join(", ") || "No recipients"}
              </AppText>
            </View>
          ))}
        </InsetGroup>
      )}
    </Page>
  );
}

function Flag({
  label,
  value,
  onChange,
}: {
  label: string;
  value: boolean;
  onChange: (value: boolean) => void;
}) {
  const { colors } = useTheme();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
      <AppText variant="caption">{label}</AppText>
      <Switch
        value={value}
        onValueChange={onChange}
        trackColor={{ true: colors.primary, false: colors.bgSoft }}
        thumbColor={value ? colors.onPrimary : colors.bgRaised}
      />
    </View>
  );
}

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "·";
  return parts
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();
}

function Field({
  value,
  placeholder,
  onChangeText,
  testID,
}: {
  value: string;
  placeholder: string;
  onChangeText: (value: string) => void;
  testID?: string;
}) {
  const { colors } = useTheme();
  return (
    <TextInput
      testID={testID}
      value={value}
      placeholder={placeholder}
      placeholderTextColor={colors.inkFaint}
      onChangeText={onChangeText}
      style={{
        minHeight: 48,
        paddingHorizontal: 16,
        color: colors.ink,
        ...typeface("body"),
        fontSize: 17,
      }}
    />
  );
}
