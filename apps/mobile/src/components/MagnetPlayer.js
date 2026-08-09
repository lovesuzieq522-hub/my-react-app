import { createElement, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Linking,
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
import {
  createTorrentSession,
  deleteTorrentSession,
  fetchTorrentProgress,
  fetchTorrentSession,
  prepareTorrentPlayable,
  saveTorrentToServer,
  selectTorrentFile
} from "../api/torrentApi";
import MagnetStreamPlayer from "./MagnetStreamPlayer";
import PrimaryButton from "./PrimaryButton";
import ScreenHeader from "./ScreenHeader";
import SwipeBackContainer from "./SwipeBackContainer";
import { colors } from "../theme/colors";
import { resolveMediaUrl } from "../utils/mediaUrl";
import { getApiErrorMessage } from "../utils/getApiErrorMessage";

function formatBytes(bytes) {
  const value = Number(bytes) || 0;
  if (value < 1024) return `${value} B`;
  if (value < 1024 * 1024) return `${(value / 1024).toFixed(1)} KB`;
  if (value < 1024 * 1024 * 1024) return `${(value / (1024 * 1024)).toFixed(1)} MB`;
  return `${(value / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

function formatSpeed(bytesPerSec) {
  return `${formatBytes(bytesPerSec)}/s`;
}

function pickDefaultVideo(files = []) {
  const videos = files.filter((file) => file.isVideo);
  const pool = videos.length ? videos : files;
  if (!pool.length) return null;
  return [...pool].sort((a, b) => b.length - a.length)[0];
}

export default function MagnetPlayer({ onBack }) {
  const sessionIdRef = useRef(null);
  const autoSelectedRef = useRef(false);
  const fileInputRef = useRef(null);
  const [magnetUri, setMagnetUri] = useState("");
  const [torrentFileName, setTorrentFileName] = useState("");
  const [torrentFileBase64, setTorrentFileBase64] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [selecting, setSelecting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [preparing, setPreparing] = useState(false);
  const [session, setSession] = useState(null);
  const [progress, setProgress] = useState(null);
  const [savedInfo, setSavedInfo] = useState(null);

  const selectedFile = useMemo(() => {
    if (!session || session.selectedIndex == null) return null;
    return session.files?.[session.selectedIndex] || null;
  }, [session]);

  const status = progress?.status || session?.status || null;
  const fileDone = Boolean(progress?.done);
  const filePercent = Math.min(100, Math.round(((progress?.fileProgress || 0) * 1000) / 10));
  const playableStatus = progress?.playableStatus || "idle";
  const playUrlRaw = progress?.playUrl || session?.playUrl || null;
  const playContentType = progress?.playContentType || session?.playContentType || null;
  const directPlayable = Boolean(progress?.directPlayable);

  // 优先播转码后的地址；仅 mp4/mov 等才尝试原始直链
  const playbackUrl = playUrlRaw
    ? resolveMediaUrl(playUrlRaw)
    : directPlayable && session?.streamUrl
      ? resolveMediaUrl(session.streamUrl)
      : null;
  const playbackReady = Boolean(playUrlRaw) || directPlayable;
  const playbackType = playUrlRaw ? playContentType : "progressive";

  const canTransfer =
    (progress?.numPeers || 0) > 0 ||
    (progress?.fileProgress || 0) > 0 ||
    fileDone;

  const downloadUrl =
    status === "ready" && session?.downloadUrl ? resolveMediaUrl(session.downloadUrl) : null;

  const cleanupSession = useCallback(async () => {
    const id = sessionIdRef.current;
    if (!id) return;
    sessionIdRef.current = null;
    autoSelectedRef.current = false;
    try {
      await deleteTorrentSession(id);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    return () => {
      cleanupSession();
    };
  }, [cleanupSession]);

  const handleSelectFile = useCallback(async (file, { silent = false } = {}) => {
    if (!sessionIdRef.current) return;

    try {
      setSelecting(true);
      setSavedInfo(null);
      const data = await selectTorrentFile(sessionIdRef.current, file.index);
      setSession(data);
      setProgress(data.progress || null);
    } catch (error) {
      if (!silent) {
        Alert.alert("选择失败", getApiErrorMessage(error, "无法选择该文件"));
      }
    } finally {
      setSelecting(false);
    }
  }, []);

  useEffect(() => {
    if (!session?.sessionId) return undefined;

    let cancelled = false;

    async function poll() {
      try {
        const data = await fetchTorrentProgress(session.sessionId);
        if (cancelled) return;
        setProgress(data);

        if (data.status === "ready" && (!session.files?.length || session.status !== "ready")) {
          const detail = await fetchTorrentSession(session.sessionId);
          if (cancelled) return;
          setSession(detail);
          setProgress(detail.progress || data);
          setSubmitting(false);

          if (!autoSelectedRef.current && detail.selectedIndex == null) {
            const preferred = pickDefaultVideo(detail.files);
            if (preferred) {
              autoSelectedRef.current = true;
              await handleSelectFile(preferred, { silent: true });
            }
          }
        }

        if (data.status === "error") {
          setSubmitting(false);
          setSession((prev) =>
            prev
              ? {
                  ...prev,
                  status: "error",
                  error: data.error
                }
              : prev
          );
        }
      } catch {
        // ignore transient poll errors
      }
    }

    poll();
    const timer = setInterval(poll, 1500);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [session?.sessionId, session?.status, session?.files?.length, handleSelectFile]);

  const handlePickTorrentFile = () => {
    if (Platform.OS !== "web") {
      Alert.alert(
        "提示",
        "手机端请优先用磁力链接。若解析失败，可在电脑浏览器打开本应用后上传 .torrent 文件。"
      );
      return;
    }
    fileInputRef.current?.click?.();
  };

  const handleTorrentFileChange = async (event) => {
    const file = event?.target?.files?.[0];
    if (!file) return;

    try {
      const buffer = await file.arrayBuffer();
      const bytes = new Uint8Array(buffer);
      let binary = "";
      const chunk = 0x8000;
      for (let i = 0; i < bytes.length; i += chunk) {
        binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
      }
      const base64 = btoa(binary);
      setTorrentFileBase64(base64);
      setTorrentFileName(file.name);
      if (!magnetUri.trim()) {
        setMagnetUri("magnet:?xt=urn:btih:from-torrent-file");
      }
    } catch (error) {
      Alert.alert("读取失败", error.message || "无法读取 torrent 文件");
    } finally {
      if (event?.target) event.target.value = "";
    }
  };

  const handleParse = async ({ force = false } = {}) => {
    const trimmed = magnetUri.trim();
    const hasFile = Boolean(torrentFileBase64);

    if (!hasFile && !trimmed) {
      Alert.alert("提示", "请粘贴磁力链接，或上传 .torrent 文件");
      return;
    }
    if (!hasFile && !/^magnet:\?/i.test(trimmed)) {
      Alert.alert("提示", "磁力链接需要以 magnet:? 开头");
      return;
    }

    const magnetForSession = /^magnet:\?/i.test(trimmed)
      ? trimmed
      : "magnet:?xt=urn:btih:0000000000000000000000000000000000000000";

    // 正在解析同一磁链时不要删会话、不要重复打断 DHT
    if (
      !force &&
      !hasFile &&
      sessionIdRef.current &&
      session?.magnetUri === magnetForSession &&
      (status === "resolving" || submitting)
    ) {
      setSubmitting(true);
      return;
    }

    try {
      setSubmitting(true);
      setSavedInfo(null);
      autoSelectedRef.current = false;

      const switchingMagnet =
        sessionIdRef.current &&
        session?.magnetUri &&
        session.magnetUri !== magnetForSession;
      if (force || switchingMagnet || hasFile) {
        await cleanupSession();
      }

      const data = await createTorrentSession(magnetForSession, {
        force: force || hasFile,
        torrentFileBase64: hasFile ? torrentFileBase64 : ""
      });
      sessionIdRef.current = data.sessionId;
      setSession({ ...data, magnetUri: data.magnetUri || magnetForSession });
      setProgress(data.progress || null);

      if (data.status === "ready") {
        setSubmitting(false);
        const preferred = pickDefaultVideo(data.files);
        if (preferred) {
          autoSelectedRef.current = true;
          await handleSelectFile(preferred, { silent: true });
        }
      }
    } catch (error) {
      setSubmitting(false);
      Alert.alert("解析失败", getApiErrorMessage(error, "无法解析磁力链接"));
    }
  };

  const handleSaveToServer = async () => {
    if (!session?.sessionId || session.selectedIndex == null) {
      Alert.alert("提示", "请先选择要保存的文件");
      return;
    }
    if (!canTransfer) {
      Alert.alert("请稍候", "还没有 Peers 或下载进度，请稍后再试");
      return;
    }

    try {
      setSaving(true);
      const data = await saveTorrentToServer(session.sessionId);
      setSavedInfo(data);
      Alert.alert("已保存到本地服务器", `文件已写入:\n${data.localPath}`);
    } catch (error) {
      Alert.alert("保存失败", getApiErrorMessage(error, "保存到服务器失败"));
    } finally {
      setSaving(false);
    }
  };

  const handleDownloadToDevice = async () => {
    if (!downloadUrl) {
      Alert.alert("提示", "请先选择要下载的文件");
      return;
    }
    if (!canTransfer) {
      Alert.alert("请稍候", "还没有 Peers 或下载进度，暂时无法下载");
      return;
    }

    try {
      await Linking.openURL(downloadUrl);
    } catch (error) {
      Alert.alert("下载失败", error.message || "无法开始下载");
    }
  };

  const handlePreparePlayable = async () => {
    if (!session?.sessionId || session.selectedIndex == null) {
      Alert.alert("提示", "请先选择视频文件");
      return;
    }
    if (!fileDone) {
      Alert.alert("请稍候", "需要等当前文件下载到 100% 后才能转码播放");
      return;
    }

    try {
      setPreparing(true);
      const data = await prepareTorrentPlayable(session.sessionId);
      setSession(data);
      setProgress(data.progress || progress);
    } catch (error) {
      Alert.alert("转码失败", getApiErrorMessage(error, "生成可播放版本失败"));
    } finally {
      setPreparing(false);
    }
  };

  const handleBack = () => {
    cleanupSession();
    onBack();
  };

  const overallPercent = Math.min(100, Math.round(((progress?.progress || 0) * 1000) / 10));

  const phase = progress?.resolvePhase || "";
  const phaseText =
    phase === "fetching-torrent"
      ? "正在从种子缓存拉取元数据（不依赖 Tracker）…"
      : phase === "adding-torrent-file"
        ? "已拿到 .torrent，正在载入…"
        : phase === "dht-magnet"
          ? `缓存未命中，回退 DHT/Tracker 找源… Peers ${progress?.numPeers || 0}`
          : `正在解析… Peers ${progress?.numPeers || 0}`;

  const resolveHint =
    status === "resolving"
      ? phaseText
      : status === "error"
        ? progress?.error || session?.error || "解析失败"
        : null;

  let bufferHint = "选择视频后开始下载";
  if (selectedFile) {
    if (playableStatus === "processing" || preparing) {
      bufferHint = "正在转码为可播放格式（HLS/MP4），请稍候…";
    } else if (playableStatus === "ready" && playUrlRaw) {
      bufferHint = "转码完成，可以播放";
    } else if (playableStatus === "error") {
      bufferHint = progress?.playableError || "转码失败，可点下方按钮重试";
    } else if (fileDone) {
      bufferHint = "下载完成，正在准备转码播放…";
    } else if (directPlayable) {
      bufferHint = "直链可播格式，缓冲中可尝试播放";
    } else {
      bufferHint = `下载中 ${filePercent}%（${formatBytes(progress?.fileDownloaded || 0)} / ${formatBytes(
        progress?.fileLength || selectedFile.length
      )}）。mkv 等格式需下完后转码才能播`;
    }
  }

  return (
    <SwipeBackContainer onBack={handleBack}>
      <SafeAreaView style={styles.safeArea}>
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <ScreenHeader
            title="磁力播放"
            subtitle="本地服务器解析 · 边下边播"
            onBack={handleBack}
          />

          <View style={styles.inputCard}>
            <Text style={styles.label}>磁力链接</Text>
            <TextInput
              style={styles.input}
              value={magnetUri}
              onChangeText={setMagnetUri}
              placeholder="magnet:?xt=urn:btih:..."
              placeholderTextColor={colors.mutedText}
              autoCapitalize="none"
              autoCorrect={false}
              multiline
              numberOfLines={4}
              textAlignVertical="top"
            />
            <PrimaryButton
              title={torrentFileName ? `已选: ${torrentFileName}` : "上传 .torrent 文件（推荐）"}
              variant="ghost"
              onPress={handlePickTorrentFile}
            />
            {Platform.OS === "web"
              ? createElement("input", {
                  ref: fileInputRef,
                  type: "file",
                  accept: ".torrent,application/x-bittorrent",
                  style: { display: "none" },
                  onChange: handleTorrentFileChange
                })
              : null}
            <PrimaryButton
              title={status === "resolving" || submitting ? "解析中…" : "开始解析"}
              onPress={() => handleParse({ force: false })}
              disabled={status === "resolving" || submitting}
            />
            {status === "error" || (status === "resolving" && (progress?.numPeers || 0) === 0) ? (
              <PrimaryButton
                title="强制重新解析"
                variant="ghost"
                onPress={() => handleParse({ force: true })}
              />
            ) : null}
          </View>

          {status === "resolving" || (submitting && status !== "ready") ? (
            <View style={styles.loadingBox}>
              <ActivityIndicator size="large" color={colors.primary} />
              <Text style={styles.loadingText}>{resolveHint}</Text>
              <Text style={styles.metaText}>
                会先查公开种子缓存；失败才走 DHT。只需点一次，请勿连点。
              </Text>
            </View>
          ) : null}

          {status === "error" ? (
            <View style={styles.errorBox}>
              <Text style={styles.errorText}>{resolveHint}</Text>
              <Text style={[styles.metaText, { marginTop: 8 }]}>
                可点「强制重新解析」再试一次。
              </Text>
            </View>
          ) : null}

          {status === "ready" && session ? (
            <>
              <View style={styles.section}>
                <Text style={styles.sectionTitle}>{session.name || "已解析种子"}</Text>
                <Text style={styles.metaText}>
                  文件 {session.files?.length || 0} 个 · Peers {progress?.numPeers || 0} · 整包{" "}
                  {overallPercent}%
                </Text>
                <Text style={styles.metaText}>
                  种子显示名可能是英文；网盘里的「消失的爱人」多半是网盘重命名，以文件列表为准。
                </Text>

                <View style={styles.progressTrack}>
                  <View
                    style={[
                      styles.progressFill,
                      { width: `${selectedFile ? filePercent : overallPercent}%` }
                    ]}
                  />
                </View>
                <Text style={styles.progressText}>
                  {bufferHint} · {formatSpeed(progress?.downloadSpeed || 0)}
                </Text>
              </View>

              <MagnetStreamPlayer
                streamUrl={playbackUrl}
                contentType={playbackType}
                title={selectedFile?.name}
                ready={playbackReady}
                statusText={bufferHint}
              />

              <View style={styles.section}>
                <Text style={styles.sectionTitle}>选择文件</Text>
                <View style={styles.fileList}>
                  {(session.files || []).map((file) => {
                    const active = session.selectedIndex === file.index;
                    return (
                      <Pressable
                        key={`${file.index}-${file.name}`}
                        style={[styles.fileRow, active && styles.fileRowActive]}
                        onPress={() => handleSelectFile(file)}
                        disabled={selecting}
                      >
                        <Ionicons
                          name={file.isVideo ? "videocam-outline" : "document-outline"}
                          size={18}
                          color={active ? colors.primary : colors.mutedText}
                        />
                        <View style={styles.fileTextBox}>
                          <Text
                            style={[styles.fileName, active && styles.fileNameActive]}
                            numberOfLines={2}
                          >
                            {file.name}
                          </Text>
                          <Text style={styles.fileMeta}>
                            {formatBytes(file.length)}
                            {file.isVideo ? " · 视频" : ""}
                          </Text>
                        </View>
                        {active ? (
                          <Ionicons name="checkmark-circle" size={20} color={colors.primary} />
                        ) : null}
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              <View style={styles.actions}>
                <PrimaryButton
                  title={
                    preparing || playableStatus === "processing"
                      ? "转码中…"
                      : playableStatus === "ready"
                        ? "重新转码播放"
                        : "转码并播放"
                  }
                  onPress={handlePreparePlayable}
                  disabled={
                    preparing ||
                    playableStatus === "processing" ||
                    session.selectedIndex == null ||
                    !fileDone
                  }
                />
                <PrimaryButton
                  title={saving ? "保存中…" : "保存到服务器本地"}
                  variant="ghost"
                  onPress={handleSaveToServer}
                  disabled={saving || session.selectedIndex == null || !canTransfer}
                />
                <PrimaryButton
                  title="下载到此设备"
                  variant="ghost"
                  onPress={handleDownloadToDevice}
                  disabled={session.selectedIndex == null || !canTransfer}
                />
              </View>

              {savedInfo ? (
                <View style={styles.savedBox}>
                  <Text style={styles.savedTitle}>已保存</Text>
                  <Text style={styles.savedText}>{savedInfo.localPath}</Text>
                </View>
              ) : null}

              <Text style={styles.hint}>
                推荐流程：选视频 → 等下载到 100% → 自动/手动「转码并播放」。mkv/avi/hevc
                不能直接播，需要本地 ffmpeg 转成 HLS/MP4。Peers 为 0 时无法继续下载。
                {Platform.OS !== "web" ? " 手机需能访问电脑局域网 IP。" : ""}
              </Text>
            </>
          ) : null}
        </ScrollView>
      </SafeAreaView>
    </SwipeBackContainer>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.background
  },
  scrollContent: {
    paddingHorizontal: 18,
    paddingBottom: 36,
    gap: 16
  },
  inputCard: {
    backgroundColor: colors.card,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 14,
    gap: 12
  },
  label: {
    fontSize: 14,
    fontWeight: "700",
    color: colors.text
  },
  input: {
    minHeight: 96,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
    color: colors.text,
    backgroundColor: "#fafbfc",
    lineHeight: 19
  },
  loadingBox: {
    minHeight: 120,
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    paddingHorizontal: 12
  },
  loadingText: {
    fontSize: 13,
    color: colors.text,
    textAlign: "center"
  },
  errorBox: {
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#fecaca",
    backgroundColor: "#fef2f2",
    padding: 12
  },
  errorText: {
    fontSize: 13,
    lineHeight: 19,
    color: "#b91c1c"
  },
  section: {
    gap: 8
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: "800",
    color: colors.text
  },
  metaText: {
    fontSize: 12,
    color: colors.mutedText,
    textAlign: "center"
  },
  progressTrack: {
    height: 8,
    borderRadius: 999,
    backgroundColor: "#e5e7eb",
    overflow: "hidden"
  },
  progressFill: {
    height: "100%",
    backgroundColor: "#0f766e"
  },
  progressText: {
    fontSize: 12,
    color: colors.mutedText
  },
  fileList: {
    gap: 8
  },
  fileRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card
  },
  fileRowActive: {
    borderColor: "#99f6e4",
    backgroundColor: "#f0fdfa"
  },
  fileTextBox: {
    flex: 1,
    gap: 2
  },
  fileName: {
    fontSize: 13,
    fontWeight: "600",
    color: colors.text,
    lineHeight: 18
  },
  fileNameActive: {
    color: "#0f766e"
  },
  fileMeta: {
    fontSize: 12,
    color: colors.mutedText
  },
  actions: {
    gap: 10
  },
  savedBox: {
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#a7f3d0",
    backgroundColor: "#ecfdf5",
    padding: 12,
    gap: 4
  },
  savedTitle: {
    fontSize: 13,
    fontWeight: "700",
    color: "#065f46"
  },
  savedText: {
    fontSize: 12,
    color: "#047857",
    lineHeight: 18
  },
  hint: {
    fontSize: 12,
    lineHeight: 18,
    color: colors.mutedText
  }
});
