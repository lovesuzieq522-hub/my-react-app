import { useMemo, useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import PrimaryButton from "./PrimaryButton";
import { login, register } from "../api/authApi";
import { colors } from "../theme/colors";
import { getApiErrorMessage } from "../utils/getApiErrorMessage";

const USERNAME_PATTERN = /^[A-Za-z0-9_一-鿿]{2,20}$/;

function detectLoginKind(value) {
  const trimmed = value.trim();
  if (!trimmed) return "empty";
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) return "email";
  if (/^1[3-9]\d{9}$/.test(trimmed)) return "phone";
  return "username";
}

export default function AuthScreen({ onAuthenticated }) {
  const [mode, setMode] = useState("login");
  const [loginKey, setLoginKey] = useState("");
  const [identifier, setIdentifier] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [touched, setTouched] = useState({});
  const [submitError, setSubmitError] = useState("");

  const isLogin = mode === "login";
  const loginKind = detectLoginKind(isLogin ? loginKey : identifier);

  const validation = useMemo(() => {
    const errors = {};

    if (isLogin) {
      if (!loginKey.trim()) {
        errors.loginKey = "请输入邮箱/手机号/用户名";
      } else if (loginKind === "email" || loginKind === "phone" || loginKind === "username") {
        // 任意一种格式都允许,交给后端做最终匹配
      }
    } else {
      if (!identifier.trim()) {
        errors.identifier = "请输入邮箱或手机号";
      } else if (loginKind !== "email" && loginKind !== "phone") {
        errors.identifier = "邮箱或手机号格式不正确";
      }
    }

    if (!isLogin) {
      const trimmedUsername = username.trim();
      if (!trimmedUsername) {
        errors.username = "请输入用户名";
      } else if (
        trimmedUsername.length < 2 ||
        trimmedUsername.length > 20 ||
        !USERNAME_PATTERN.test(trimmedUsername)
      ) {
        errors.username = "用户名为 2-20 位,支持中英文/数字/下划线";
      }
    }

    if (!password) {
      errors.password = "请输入密码";
    } else if (isLogin) {
      if (password.length < 6) errors.password = "密码至少 6 位";
    } else {
      if (password.length < 8) errors.password = "密码至少 8 位";
      else if (password.length > 64) errors.password = "密码最多 64 位";
    }

    if (!isLogin) {
      if (!confirmPassword) {
        errors.confirmPassword = "请再次输入密码";
      } else if (confirmPassword !== password) {
        errors.confirmPassword = "两次输入的密码不一致";
      }
    }

    return errors;
  }, [isLogin, loginKey, identifier, loginKind, username, password, confirmPassword]);

  const isFormValid = Object.keys(validation).length === 0;

  const switchMode = (nextMode) => {
    setMode(nextMode);
    setTouched({});
    setSubmitError("");
    if (nextMode === "login") {
      setIdentifier("");
      setUsername("");
      setConfirmPassword("");
    } else {
      setLoginKey("");
    }
  };

  const handleSubmit = async () => {
    setTouched({
      loginKey: true,
      identifier: true,
      username: true,
      password: true,
      confirmPassword: true
    });
    setSubmitError("");

    if (!isFormValid) return;

    try {
      setSubmitting(true);
      const user = isLogin
        ? await login(loginKey.trim(), password)
        : await register(identifier.trim(), password, username.trim());
      onAuthenticated(user);
    } catch (error) {
      setSubmitError(getApiErrorMessage(error));
    } finally {
      setSubmitting(false);
    }
  };

  const renderFieldError = (field) => {
    if (!touched[field] || !validation[field]) return null;
    return <Text style={styles.errorText}>{validation[field]}</Text>;
  };

  const loginPlaceholder = "请输入用户名";
  const loginKeyboard =
    loginKind === "phone"
      ? "phone-pad"
      : loginKind === "email"
        ? "email-address"
        : "default";

  return (
    <SafeAreaView style={styles.safeArea}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.header}>
            <Text style={styles.title}>{isLogin ? "登录" : "注册"}</Text>
            <Text style={styles.subtitle}>
              {isLogin
                ? "欢迎回来,使用邮箱、手机号或用户名继续"
                : "填写信息,创建你的账号"}
            </Text>
          </View>

          <View style={styles.form}>
            {isLogin ? (
              <View>
                <TextInput
                  value={loginKey}
                  onChangeText={setLoginKey}
                  onBlur={() => setTouched((prev) => ({ ...prev, loginKey: true }))}
                  placeholder={loginPlaceholder}
                  autoCapitalize="none"
                  autoCorrect={false}
                  keyboardType={loginKeyboard}
                  style={[
                    styles.input,
                    touched.loginKey && validation.loginKey && styles.inputError
                  ]}
                />
                {renderFieldError("loginKey")}
              </View>
            ) : (
              <>
                <View>
                  <TextInput
                    value={identifier}
                    onChangeText={setIdentifier}
                    onBlur={() => setTouched((prev) => ({ ...prev, identifier: true }))}
                    placeholder="邮箱或手机号"
                    autoCapitalize="none"
                    autoCorrect={false}
                    keyboardType={
                      loginKind === "phone"
                        ? "phone-pad"
                        : loginKind === "email"
                          ? "email-address"
                          : "default"
                    }
                    style={[
                      styles.input,
                      touched.identifier && validation.identifier && styles.inputError
                    ]}
                  />
                  {renderFieldError("identifier")}
                </View>

                <View>
                  <TextInput
                    value={username}
                    onChangeText={setUsername}
                    onBlur={() => setTouched((prev) => ({ ...prev, username: true }))}
                    placeholder="用户名(2-20 位,中英文/数字/下划线)"
                    autoCapitalize="none"
                    autoCorrect={false}
                    maxLength={20}
                    style={[
                      styles.input,
                      touched.username && validation.username && styles.inputError
                    ]}
                  />
                  {renderFieldError("username")}
                </View>
              </>
            )}

            <View>
              <View style={styles.passwordRow}>
                <TextInput
                  value={password}
                  onChangeText={setPassword}
                  onBlur={() => setTouched((prev) => ({ ...prev, password: true }))}
                  placeholder="密码"
                  secureTextEntry={!showPassword}
                  style={[
                    styles.input,
                    styles.passwordInput,
                    touched.password && validation.password && styles.inputError
                  ]}
                />
                <Pressable
                  onPress={() => setShowPassword((prev) => !prev)}
                  hitSlop={10}
                  style={styles.eyeButton}
                >
                  <Ionicons
                    name={showPassword ? "eye-off-outline" : "eye-outline"}
                    size={20}
                    color={colors.mutedText}
                  />
                </Pressable>
              </View>
              {renderFieldError("password")}
            </View>

            {!isLogin && (
              <View>
                <View style={styles.passwordRow}>
                  <TextInput
                    value={confirmPassword}
                    onChangeText={setConfirmPassword}
                    onBlur={() =>
                      setTouched((prev) => ({ ...prev, confirmPassword: true }))
                    }
                    placeholder="再次输入密码"
                    secureTextEntry={!showPassword}
                    style={[
                      styles.input,
                      styles.passwordInput,
                      touched.confirmPassword &&
                        validation.confirmPassword &&
                        styles.inputError
                    ]}
                  />
                </View>
                {renderFieldError("confirmPassword")}
              </View>
            )}

            {submitError ? <Text style={styles.submitError}>{submitError}</Text> : null}

            <PrimaryButton
              title={
                submitting
                  ? isLogin
                    ? "登录中..."
                    : "注册中..."
                  : isLogin
                    ? "登录"
                    : "注册"
              }
              disabled={submitting}
              onPress={handleSubmit}
            />
            <PrimaryButton
              title={isLogin ? "没有账号,去注册" : "已有账号,去登录"}
              variant="ghost"
              onPress={() => switchMode(isLogin ? "register" : "login")}
            />
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  safeArea: {
    flex: 1,
    backgroundColor: colors.background
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: "center",
    paddingHorizontal: 22,
    paddingVertical: 24
  },
  header: {
    marginBottom: 24
  },
  title: {
    color: colors.text,
    fontSize: 30,
    fontWeight: "800"
  },
  subtitle: {
    marginTop: 8,
    color: colors.mutedText,
    fontSize: 15
  },
  form: {
    gap: 12
  },
  input: {
    minHeight: 48,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
    paddingHorizontal: 14,
    color: colors.text,
    fontSize: 15
  },
  inputError: {
    borderColor: "#dc2626"
  },
  errorText: {
    marginTop: 6,
    color: "#dc2626",
    fontSize: 13
  },
  submitError: {
    color: "#dc2626",
    fontSize: 14,
    marginTop: 4
  },
  passwordRow: {
    position: "relative",
    justifyContent: "center"
  },
  passwordInput: {
    paddingRight: 44
  },
  eyeButton: {
    position: "absolute",
    right: 12,
    height: 48,
    width: 32,
    alignItems: "center",
    justifyContent: "center"
  }
});
