import {
  doc,
  getDoc,
  setDoc,
  updateDoc,
  arrayUnion,
  arrayRemove,
  serverTimestamp,
} from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";

// ====== DAFTAR BLOKIR ======
// File ini dipakai bersama oleh home.js dan community.js,
// jadi daftar blokirnya otomatis sama di keduanya.
let blocked = new Set();
let initPromise = null;
let initUid = null;

// Muat daftar blokir sekali (aman dipanggil berkali-kali)
export function initSafety(db, uid) {
  if (initPromise && initUid === uid) return initPromise;
  initUid = uid;
  initPromise = getDoc(doc(db, "users", uid))
    .then((snap) => {
      blocked = new Set(snap.exists() ? snap.data().blocked || [] : []);
    })
    .catch((err) => {
      console.error(err);
      initPromise = null; // supaya bisa dicoba lagi
    });
  return initPromise;
}

export const isBlocked = (uid) => blocked.has(uid);

export async function blockUser(db, myUid, targetUid) {
  await updateDoc(doc(db, "users", myUid), { blocked: arrayUnion(targetUid) });
  blocked.add(targetUid);
}

export async function unblockUser(db, myUid, targetUid) {
  await updateDoc(doc(db, "users", myUid), { blocked: arrayRemove(targetUid) });
  blocked.delete(targetUid);
}

// ====== LAPOR ======
async function sendReport(db, info, reason) {
  // ID tetap -> satu orang hanya bisa melapor satu kali per pesan
  await setDoc(doc(db, "reports", `${info.reporterUid}_${info.messageId}`), {
    reporterUid: info.reporterUid,
    reportedUid: info.reportedUid,
    kind: info.kind, // "chat" atau "group"
    chatId: info.chatId,
    messageId: info.messageId,
    text: String(info.text).slice(0, 500), // salinan pesan, jaga-jaga kalau dihapus
    reason: reason,
    createdAt: serverTimestamp(),
  });
}

// Popup pilih alasan. Hasilnya { reason, alsoBlock } atau null kalau dibatalkan.
// Isinya teks tetap (bukan input user), jadi aman memakai innerHTML.
function askReportReason() {
  return new Promise((resolve) => {
    const overlay = document.createElement("div");
    overlay.className = "modal-overlay";
    overlay.innerHTML = `
      <div class="modal-box" role="dialog" aria-modal="true">
        <h3>Laporkan pesan ini</h3>
        <p class="sub">Pilih alasan laporan:</p>
        <label class="modal-opt"><input type="radio" name="alasanLapor" value="kasar" checked /> Kata kasar / hinaan</label>
        <label class="modal-opt"><input type="radio" name="alasanLapor" value="ancaman" /> Ancaman</label>
        <label class="modal-opt"><input type="radio" name="alasanLapor" value="pribadi" /> Minta / membagikan data pribadi</label>
        <label class="modal-opt"><input type="radio" name="alasanLapor" value="lainnya" /> Lainnya</label>
        <label class="modal-opt"><input type="checkbox" id="alsoBlock" /> Blokir pengirim ini juga</label>
        <div class="modal-actions">
          <button type="button" class="btn-secondary" data-act="cancel">Batal</button>
          <button type="button" class="btn-primary" data-act="send">Kirim laporan</button>
        </div>
      </div>`;
    document.body.appendChild(overlay);

    const close = (value) => {
      overlay.remove();
      resolve(value);
    };

    overlay.addEventListener("click", (e) => {
      if (e.target === overlay) close(null); // klik area gelap = batal
    });
    overlay
      .querySelector('[data-act="cancel"]')
      .addEventListener("click", () => close(null));
    overlay.querySelector('[data-act="send"]').addEventListener("click", () => {
      const reason = overlay.querySelector(
        'input[name="alasanLapor"]:checked',
      ).value;
      const alsoBlock = overlay.querySelector("#alsoBlock").checked;
      close({ reason, alsoBlock });
    });
  });
}

// Dipanggil saat user klik "Lapor". Hasil: { cancelled, sent, blocked }
export async function startReport(db, info) {
  const pilihan = await askReportReason();
  if (!pilihan) return { cancelled: true, sent: false, blocked: false };

  let sent = false;
  let didBlock = false;

  try {
    await sendReport(db, info, pilihan.reason);
    sent = true;
  } catch (err) {
    console.error(err);
  }

  if (pilihan.alsoBlock) {
    try {
      await blockUser(db, info.reporterUid, info.reportedUid);
      didBlock = true;
    } catch (err) {
      console.error(err);
    }
  }
  return { cancelled: false, sent, blocked: didBlock };
}
