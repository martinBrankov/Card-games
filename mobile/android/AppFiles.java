package __PACKAGE__;

import android.content.Context;
import android.content.SharedPreferences;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * The pictures, models and sounds that are not inside the app (public/app/files.json, written by mobile/app.mjs): each
 * comes from the site the first time a page asks for it and stays on the phone, under the hash of its content. When
 * there is no room, the games not played for the longest time lose theirs. Only data comes this way, never code.
 */
class AppFiles {

    /** Room the phone keeps for itself: below it older games make place. */
    private static final long RESERVE = 200L << 20;
    /** Below this nothing more is downloaded, even if there is nothing left to remove. */
    private static final long LEAST = 20L << 20;

    private static class Entry {

        final String path;
        final String hash;
        final long size;

        Entry(String path, String hash, long size) {
            this.path = path;
            this.hash = hash;
            this.size = size;
        }
    }

    private final Context context;
    private final File folder;
    /** Game → when it was last opened. */
    private final SharedPreferences played;
    private final Map<String, Entry> files = new HashMap<>();
    private final Map<String, List<Entry>> games = new HashMap<>();
    private final ConcurrentHashMap<String, Object> locks = new ConcurrentHashMap<>();
    private String site;
    private String source;

    AppFiles(Context context) throws IOException, JSONException {
        this.context = context;
        folder = new File(context.getNoBackupFilesDir(), "files");
        if (!folder.isDirectory() && !folder.mkdirs()) throw new IOException("No folder for the downloads");
        played = context.getSharedPreferences("played", Context.MODE_PRIVATE);
        read();
        forgetOld();
    }

    private void read() throws IOException, JSONException {
        ByteArrayOutputStream text = new ByteArrayOutputStream();
        try (InputStream in = context.getAssets().open("public/app/files.json")) {
            copy(in, text);
        }
        JSONObject data = new JSONObject(text.toString("UTF-8"));
        site = data.getString("site");
        source = data.getString("source");
        JSONArray list = data.getJSONArray("files");
        List<Entry> order = new ArrayList<>();
        for (int i = 0; i < list.length(); i++) {
            JSONArray row = list.getJSONArray(i);
            Entry entry = new Entry(row.getString(0), row.getString(1), row.getLong(2));
            order.add(entry);
            files.put("/" + entry.path, entry);
        }
        JSONObject byGame = data.getJSONObject("games");
        for (java.util.Iterator<String> ids = byGame.keys(); ids.hasNext(); ) {
            String id = ids.next();
            JSONArray indexes = byGame.getJSONArray(id);
            List<Entry> own = new ArrayList<>();
            for (int i = 0; i < indexes.length(); i++) own.add(order.get(indexes.getInt(i)));
            games.put(id, own);
        }
    }

    /** After an update of the app: the pictures that no game uses any more. */
    private void forgetOld() {
        Set<String> known = new HashSet<>();
        for (Entry entry : files.values()) known.add(entry.hash);
        File[] kept = folder.listFiles();
        if (kept != null) for (File file : kept) if (!known.contains(file.getName())) file.delete();
    }

    boolean has(String path) {
        return files.containsKey(path);
    }

    private File place(Entry entry) {
        return new File(folder, entry.hash);
    }

    private boolean here(Entry entry) {
        return place(entry).length() == entry.size;
    }

    /** The file of `path`, downloaded on the first read: the page's other requests do not wait for it. */
    InputStream open(String path) {
        Entry entry = files.get(path);
        return new InputStream() {
            private InputStream file;

            private InputStream file() throws IOException {
                if (file == null) file = new FileInputStream(fetch(entry));
                return file;
            }

            @Override
            public int read() throws IOException {
                return file().read();
            }

            @Override
            public int read(byte[] bytes, int from, int length) throws IOException {
                return file().read(bytes, from, length);
            }

            @Override
            public int available() throws IOException {
                return file == null ? 0 : file.available();
            }

            @Override
            public void close() throws IOException {
                if (file != null) file.close();
            }
        };
    }

    private File fetch(Entry entry) throws IOException {
        synchronized (locks.computeIfAbsent(entry.hash, (key) -> new Object())) {
            if (here(entry)) return place(entry);
            try {
                return download(new URL(site + entry.path + "?h=" + entry.hash), entry);
            } catch (IOException changed) {
                // The site has a newer picture, or none: the one of this version of the app is in the repository.
                String folder = entry.path.startsWith("asset-packs/") ? "app/public/" : "";
                return download(new URL(source + folder + entry.path), entry);
            }
        }
    }

    private File download(URL url, Entry entry) throws IOException {
        File part = new File(folder, entry.hash + ".part");
        HttpURLConnection connection = (HttpURLConnection) url.openConnection();
        connection.setConnectTimeout(10000);
        connection.setReadTimeout(20000);
        connection.setRequestProperty("Accept-Encoding", "identity");
        try {
            if (connection.getResponseCode() != 200) throw new IOException(url + ": " + connection.getResponseCode());
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            try (InputStream in = connection.getInputStream(); FileOutputStream out = new FileOutputStream(part)) {
                byte[] bytes = new byte[32768];
                long total = 0;
                for (int count; (count = in.read(bytes)) >= 0; ) {
                    total += count;
                    if (total > entry.size) throw new IOException(url + ": another file");
                    digest.update(bytes, 0, count);
                    out.write(bytes, 0, count);
                }
            }
            StringBuilder hash = new StringBuilder();
            for (byte b : digest.digest()) hash.append(String.format("%02x", b));
            if (!hash.toString().startsWith(entry.hash)) throw new IOException(url + ": another file");
            if (!part.renameTo(place(entry))) throw new IOException("Cannot keep " + entry.path);
            return place(entry);
        } catch (NoSuchAlgorithmException impossible) {
            throw new IOException(impossible);
        } finally {
            part.delete();
            connection.disconnect();
        }
    }

    /** What `game` still needs, once each. */
    private List<Entry> missing(String game) {
        List<Entry> missing = new ArrayList<>();
        Set<String> seen = new HashSet<>();
        for (Entry entry : games.getOrDefault(game, new ArrayList<>())) if (!here(entry) && seen.add(entry.hash)) missing.add(entry);
        return missing;
    }

    private static long bytes(List<Entry> entries) {
        long total = 0;
        for (Entry entry : entries) total += entry.size;
        return total;
    }

    /** `{ games: { id: bytes still to download }, all: bytes }` for the lobby. */
    synchronized String state() throws JSONException {
        JSONObject sizes = new JSONObject();
        Map<String, Long> all = new HashMap<>();
        for (String game : games.keySet()) {
            List<Entry> missing = missing(game);
            sizes.put(game, bytes(missing));
            for (Entry entry : missing) all.put(entry.hash, entry.size);
        }
        long total = 0;
        for (long size : all.values()) total += size;
        return new JSONObject().put("games", sizes).put("all", total).toString();
    }

    /**
     * `{ missing: [[path, bytes]…], bytes, room }` for a game about to be downloaded. With `play` it is being opened:
     * it counts as played now, and older games may make room for it.
     */
    synchronized String need(String game, boolean play) throws JSONException {
        if (play && games.containsKey(game)) played.edit().putLong(game, System.currentTimeMillis()).apply();
        List<Entry> missing = missing(game);
        long bytes = bytes(missing);
        if (play && bytes > 0) makeRoom(bytes, game);
        JSONArray list = new JSONArray();
        for (Entry entry : missing) list.put(new JSONArray().put(entry.path).put(entry.size));
        long least = play ? LEAST : RESERVE;
        return new JSONObject()
            .put("missing", list)
            .put("bytes", bytes)
            .put("room", bytes == 0 || folder.getUsableSpace() >= bytes + least)
            .toString();
    }

    /** Removes the downloads of whole games, the one not played for the longest time first, never those of `keep`. */
    private void makeRoom(long bytes, String keep) {
        List<String> order = new ArrayList<>(games.keySet());
        order.remove(keep);
        order.sort((a, b) -> Long.compare(played.getLong(a, 0), played.getLong(b, 0)));
        for (int i = 0; i < order.size() && folder.getUsableSpace() < bytes + RESERVE; i++) {
            Set<String> needed = new HashSet<>();
            for (Entry entry : games.get(keep)) needed.add(entry.hash);
            // What it shares with a game played later stays with that game.
            for (String later : order.subList(i + 1, order.size())) {
                if (played.getLong(later, 0) > 0) for (Entry entry : games.get(later)) needed.add(entry.hash);
            }
            for (Entry entry : games.get(order.get(i))) if (!needed.contains(entry.hash)) place(entry).delete();
        }
    }

    static InputStream text(String text) {
        return new java.io.ByteArrayInputStream(text.getBytes(StandardCharsets.UTF_8));
    }

    private static void copy(InputStream in, java.io.OutputStream out) throws IOException {
        byte[] bytes = new byte[32768];
        for (int count; (count = in.read(bytes)) >= 0; ) out.write(bytes, 0, count);
    }
}
