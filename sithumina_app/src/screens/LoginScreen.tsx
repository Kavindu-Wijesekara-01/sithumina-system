import React, { useState } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Image,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
} from "react-native";
import { signInAdmin, signInDriver, type AppSession } from "../services/session";

interface LoginScreenProps {
  onLoginSuccess: (session: AppSession) => void;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({ onLoginSuccess }) => {
  // Riders and owners need only their ID; the Admin also needs a password
  const [mode, setMode] = useState<"driver" | "admin">("driver");
  const isAdmin = mode === "admin";
  const [loginId, setLoginId] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleLogin = async () => {
    const trimmed = loginId.trim();
    if (!trimmed || (isAdmin && !password)) {
      setErrorMessage(isAdmin ? "Enter your ID and password" : "Enter your Driver or Owner ID");
      return;
    }

    setLoading(true);
    setErrorMessage(null);

    try {
      onLoginSuccess(isAdmin ? await signInAdmin(trimmed, password) : await signInDriver(trimmed));
    } catch (err: any) {
      setErrorMessage(err?.message || "Sign-in failed. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      style={styles.screen}
    >
      {/* Background Decorative Organic Shapes */}
      <View style={styles.bgBlobTopRight} pointerEvents="none" />
      <View style={styles.bgBlobMidRight} pointerEvents="none" />
      <View style={styles.bgRoadCurve} pointerEvents="none" />

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.centerContainer}>
          {/* Logo */}
          <View style={styles.logoContainer}>
            <Image
              source={require("../../assets/icon.png")}
              style={styles.logo}
              resizeMode="contain"
            />
          </View>

          {/* App Title */}
          <Text style={styles.title}>Sithumina Transport</Text>

          {/* Riders & Admin Pill Badge */}
          <View style={styles.badge}>
            <Text style={styles.badgeText}>Drivers, Riders & Admin</Text>
          </View>

          {/* Form Area */}
          <View style={styles.formContainer}>
            <View style={styles.modeRow}>
              {(
                [
                  ["driver", "Driver / Owner"],
                  ["admin", "Admin"],
                ] as const
              ).map(([id, label]) => (
                <TouchableOpacity
                  key={id}
                  style={[styles.modeButton, mode === id && styles.modeButtonOn]}
                  onPress={() => {
                    setMode(id);
                    setLoginId("");
                    setPassword("");
                    setErrorMessage(null);
                  }}
                  disabled={loading}
                  accessibilityRole="button"
                  accessibilityState={{ selected: mode === id }}
                >
                  <Text style={[styles.modeText, mode === id && styles.modeTextOn]}>{label}</Text>
                </TouchableOpacity>
              ))}
            </View>

            {/* Input Field */}
            <View style={styles.inputContainer}>
              <TextInput
                style={styles.textInput}
                placeholder={isAdmin ? "Admin ID" : "Driver or Owner ID"}
                placeholderTextColor="#7D5E06"
                value={loginId}
                onChangeText={(text) => {
                  setLoginId(text);
                  if (errorMessage) setErrorMessage(null);
                }}
                // IDs are case sensitive, so the keyboard must not change what is typed
                autoCapitalize="none"
                autoCorrect={false}
                spellCheck={false}
                editable={!loading}
                onSubmitEditing={isAdmin ? undefined : handleLogin}
              />
            </View>

            {isAdmin ? (
              <View style={styles.inputContainer}>
                <TextInput
                  style={styles.textInput}
                  placeholder="Password"
                  placeholderTextColor="#7D5E06"
                  value={password}
                  onChangeText={(text) => {
                    setPassword(text);
                    if (errorMessage) setErrorMessage(null);
                  }}
                  secureTextEntry
                  autoCapitalize="none"
                  autoCorrect={false}
                  textContentType="password"
                  editable={!loading}
                  onSubmitEditing={handleLogin}
                />
              </View>
            ) : null}

            <Text style={styles.idHint}>
              {isAdmin
                ? "Type your ID exactly as issued. Capital letters matter."
                : "Type your ID exactly as issued, for example r001. No password is needed."}
            </Text>

            {/* Error Message */}
            {errorMessage && (
              <View style={styles.errorContainer}>
                <Text style={styles.errorText}>{errorMessage}</Text>
              </View>
            )}

            {/* Login Button */}
            <TouchableOpacity
              style={[styles.loginButton, loading && styles.loginButtonDisabled]}
              onPress={handleLogin}
              disabled={loading}
              activeOpacity={0.88}
            >
              {loading ? (
                <ActivityIndicator color="#FDB813" size="small" />
              ) : (
                <Text style={styles.loginButtonText}>Login ➔</Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: "#FDB813", // Sithumina brand golden yellow
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: "center",
    paddingHorizontal: 28,
    paddingVertical: 40,
  },
  centerContainer: {
    alignItems: "center",
    width: "100%",
  },

  /* Background Organic Shapes */
  bgBlobTopRight: {
    position: "absolute",
    top: -50,
    right: -80,
    width: 320,
    height: 320,
    borderRadius: 160,
    backgroundColor: "rgba(235, 160, 0, 0.35)",
  },
  bgBlobMidRight: {
    position: "absolute",
    top: 190,
    right: -100,
    width: 280,
    height: 280,
    borderRadius: 140,
    backgroundColor: "rgba(235, 160, 0, 0.22)",
  },
  bgRoadCurve: {
    position: "absolute",
    bottom: -60,
    left: -40,
    right: -40,
    height: 200,
    borderTopWidth: 3,
    borderStyle: "dashed",
    borderColor: "rgba(185, 125, 0, 0.55)",
    borderRadius: 220,
    backgroundColor: "rgba(240, 165, 0, 0.22)",
  },

  /* Logo */
  logoContainer: {
    width: 175,
    height: 135,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 16,
  },
  logo: {
    width: "100%",
    height: "100%",
  },

  /* Title & Subtitle */
  title: {
    fontSize: 28,
    fontWeight: "900",
    color: "#B31317", // Bold crimson red matching the design
    textAlign: "center",
    letterSpacing: -0.3,
    marginBottom: 10,
  },
  badge: {
    backgroundColor: "rgba(230, 155, 0, 0.55)",
    paddingVertical: 6,
    paddingHorizontal: 22,
    borderRadius: 20,
    marginBottom: 38,
  },
  badgeText: {
    fontSize: 13.5,
    fontWeight: "800",
    color: "#1F1E1B",
  },

  /* Form */
  formContainer: {
    width: "100%",
  },
  inputContainer: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FED857", // Light creamy yellow container
    borderWidth: 1.5,
    borderColor: "#E5AA0E",
    borderRadius: 24,
    height: 62,
    paddingHorizontal: 20,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 6,
    elevation: 2,
  },
  inputIcon: {
    fontSize: 20,
    marginRight: 12,
  },
  textInput: {
    flex: 1,
    fontSize: 17,
    fontWeight: "600",
    color: "#1F1E1B",
    height: "100%",
  },

  /* Error */
  idHint: { fontSize: 12, color: "#5B4300", textAlign: "center", marginTop: 10 },
  modeRow: {
    flexDirection: "row",
    gap: 6,
    padding: 5,
    borderRadius: 22,
    backgroundColor: "rgba(230, 155, 0, 0.35)",
    marginBottom: 14,
  },
  modeButton: { flex: 1, paddingVertical: 11, borderRadius: 18, alignItems: "center" },
  modeButtonOn: { backgroundColor: "#1F1E1B" },
  modeText: { fontSize: 14, fontWeight: "800", color: "#1F1E1B" },
  modeTextOn: { color: "#FDB813" },
  errorContainer: {
    marginTop: 10,
    paddingHorizontal: 16,
    paddingVertical: 8,
    backgroundColor: "rgba(31, 30, 27, 0.85)",
    borderRadius: 14,
    alignSelf: "center",
  },
  errorText: {
    color: "#FED857",
    fontSize: 12.5,
    fontWeight: "700",
    textAlign: "center",
  },

  /* Login Button */
  loginButton: {
    backgroundColor: "#1F1E1B", // Dark charcoal black
    borderRadius: 24,
    height: 62,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 18,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.22,
    shadowRadius: 10,
    elevation: 5,
  },
  loginButtonDisabled: {
    opacity: 0.7,
  },
  loginButtonText: {
    fontSize: 18,
    fontWeight: "800",
    color: "#FDB813", // Sithumina yellow
    letterSpacing: 0.3,
  },
});
