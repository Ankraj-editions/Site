const { ZONES, VB } = require("./_regles");
const { stripe, noterSuivi, numeroCommande } = require("./_suivi");
// Reçoit la confirmation de paiement de Stripe, puis :
//  - papier crème  → crée automatiquement l'impression chez Lulu (API Print Jobs)
//  - papier blanc  → vous envoie la commande à passer à la main sur TheBookEdition
// Dans les deux cas, la commande est enregistrée dans le formulaire Netlify « commandes »
// (vous recevez l'e-mail de notification de Netlify Forms), et son suivi est rangé
// sur le paiement Stripe pour la page privée « Mes commandes » (voir _suivi.js).
// Variables d'environnement Netlify :
//   STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET,
//   LULU_CLIENT_KEY, LULU_CLIENT_SECRET, LULU_API_BASE (https://api.sandbox.lulu.com pour les tests),
//   LULU_POD_PACKAGE_ID, LULU_INTERIOR_URL, LULU_COVER_URL (facultatifs : par défaut, les PDF du dossier /impression/ du site), LULU_SHIPPING_LEVEL (MAIL par défaut),
//   CONTACT_EMAIL, SITE_URL,
//   GELATO_API_KEY, GELATO_PRODUCT_UID (affiche A3 du vision board, à copier depuis le catalogue Gelato),
//   GELATO_SHIPMENT (facultatif : "normal" par défaut), FICHIER_SECRET (liens signés des PDF),
//   BREVO_API_KEY (e-mail « vos fichiers » du vision board numérique), MAIL_EXPEDITEUR (facultatif : contact@ankrajlamaison.com)
const crypto = require("crypto");
const { lienSigne } = require("./_fichiers");

exports.handler = async (event) => {
  const sig = event.headers["stripe-signature"] || "";
  const body = event.isBase64Encoded ? Buffer.from(event.body, "base64").toString("utf8") : event.body;
  if (!verifier(body, sig, process.env.STRIPE_WEBHOOK_SECRET)) return { statusCode: 400, body: "Signature invalide" };
  const ev = JSON.parse(body);
  if (ev.type !== "checkout.session.completed") return { statusCode: 200, body: "ignoré" };
  const s = ev.data.object;
  if (s.payment_status !== "paid") return { statusCode: 200, body: "non payé" };

  const m = s.metadata || {};
  const adr = (s.collected_information && s.collected_information.shipping_details) || s.shipping_details || {};
  const a = adr.address || {};
  const c = s.customer_details || {};
  const premium = Number(m.premium || 0), standard = Number(m.standard || 0);
  const qte = (premium + standard) || Number(m.quantite || 1);
  const detail = [premium ? premium + " premium" : "", standard ? standard + " standard" : ""].filter(Boolean).join(" + ") || (m.papier ? qte + " exemplaire(s)" : "aucun livre");
  const pi = typeof s.payment_intent === "string" ? s.payment_intent : (s.payment_intent && s.payment_intent.id) || "";

  // Stripe peut renvoyer le même avis plusieurs fois : si la commande est déjà notée, on ne refait rien
  // (sinon Lulu imprimerait deux fois). En cas de souci de lecture, on continue comme avant.
  if (pi) {
    try { const p = await stripe("/v1/payment_intents/" + pi); if (p.metadata && p.metadata.numero) return { statusCode: 200, body: "déjà traitée" }; }
    catch (e) { console.error("Lecture du paiement", e.message); }
  }

  const numero = (m.numero && /^AK-[0-9A-Z-]{6,20}$/.test(m.numero)) ? m.numero : numeroCommande(s.id);
  // On marque tout de suite le paiement (avant Lulu) pour bloquer un éventuel doublon d'avis Stripe.
  if (pi) { try { await noterSuivi(pi, { numero, suivi_statut: "en_cours" }); } catch (e) { console.error("Suivi Stripe", e.message); } }
  const resume = {
    numero, commande: s.id, date: new Date().toISOString(), papier: m.papier || "blanc", imprimeur: m.imprimeur || "thebookedition", quantite: qte, premium, standard, detail, zone: m.zone,
    montant: (s.amount_total / 100).toFixed(2) + " €",
    nom: adr.name || c.name || "", email: c.email || "", telephone: c.phone || "",
    adresse: [a.line1, a.line2, a.postal_code + " " + a.city, a.state, a.country].filter(Boolean).join(", "),
  };

  const vbn = Number(m.vbn || 0), vba = Number(m.vba || 0), adu = Number(m.adu || 0);
  // Livres de la commande : détail premium/standard, ou ancienne forme (papier + quantité). Vision board seul : 0.
  const livres = (premium + standard) || (m.papier ? Number(m.quantite || 1) : 0);
  const statuts = [], suivi = { numero };
  if (m.papier === "creme") {
    try { const job = await lulu(resume, adr, c); statuts.push("Lulu : impression créée (n° " + job.id + ")"); suivi.lulu_job = job.id; suivi.suivi_statut = "lulu"; }
    catch (e) { statuts.push("⚠️ Lulu : échec, à passer à la main (" + e.message + ")"); suivi.suivi_statut = "lulu_echec"; console.error(e); }
  } else if (livres > 0) {
    statuts.push("À commander à la main sur TheBookEdition — " + detail);
    suivi.suivi_statut = "a_commander";
  }
  if (vba > 0) {
    try { const g = await gelato(resume, adr, c, m, vba); statuts.push("Gelato : affiche vision board créée (n° " + g.id + ")"); suivi.gelato = g.id; if (!suivi.suivi_statut) suivi.suivi_statut = "gelato"; }
    catch (e) { statuts.push("⚠️ Gelato : échec, affiche à commander à la main (" + e.message + ")"); suivi.suivi_statut = "gelato_echec"; console.error(e); }
  }
  if (vbn + adu > 0) {
    let mail = "";
    // E-mail facultatif : sans Brevo, le client garde son n° de commande pour retrouver ses fichiers (fichiers.html).
    if (!process.env.BREVO_API_KEY) mail = "pas d'e-mail (Brevo non activé) : le client retrouve ses fichiers avec son n° de commande";
    else try { await mailFichiers(resume, s.id, vba > 0, vbn > 0, adu > 0); mail = "e-mail avec le lien envoyé"; }
    catch (e) { mail = "⚠️ e-mail non envoyé (" + e.message + ") : le client garde la page de confirmation"; console.error(e); }
    statuts.push([vbn ? "Vision board numérique (toutes les versions)" : "", adu ? "La méthode Ankraj (vision board adulte)" : ""].filter(Boolean).join(" + ") + " : page de téléchargement + " + mail);
    if (!suivi.suivi_statut) suivi.suivi_statut = "livree";
  }
  const statut = statuts.join(" · ");
  resume.vision_board = [vbn ? vbn + " numérique (toutes les versions)" : "", adu ? adu + " méthode Ankraj (adulte)" : "", vba ? vba + " affiche (" + m.vba_l + ", " + m.vba_g + ")" : ""].filter(Boolean).join(" + ");
  if (pi) { try { await noterSuivi(pi, suivi); } catch (e) { console.error("Suivi Stripe", e.message); } }
  await noter({ ...resume, statut });
  return { statusCode: 200, body: "ok" };
};

function verifier(payload, header, secret) {
  if (!secret || !header) return false;
  const parts = Object.fromEntries(header.split(",").map((x) => x.split("=")));
  const t = parts.t, v1 = parts.v1;
  if (!t || !v1 || Math.abs(Date.now() / 1000 - Number(t)) > 300) return false;
  const att = crypto.createHmac("sha256", secret).update(t + "." + payload).digest("hex");
  return v1.length === att.length && crypto.timingSafeEqual(Buffer.from(v1), Buffer.from(att));
}

async function lulu(resume, adr, c) {
  const base = process.env.LULU_API_BASE || "https://api.sandbox.lulu.com";
  const basic = Buffer.from(process.env.LULU_CLIENT_KEY + ":" + process.env.LULU_CLIENT_SECRET).toString("base64");
  const t = await fetch(base + "/auth/realms/glasstree/protocol/openid-connect/token", {
    method: "POST", headers: { Authorization: "Basic " + basic, "Content-Type": "application/x-www-form-urlencoded" },
    body: "grant_type=client_credentials",
  });
  if (!t.ok) throw new Error("authentification " + t.status);
  const { access_token } = await t.json();
  const a = adr.address || {};
  const r = await fetch(base + "/print-jobs/", {
    method: "POST", headers: { Authorization: "Bearer " + access_token, "Content-Type": "application/json" },
    body: JSON.stringify({
      external_id: resume.numero, // n° court AK-… : s'affiche sur le bordereau si l'option Lulu « my Order IDs » est cochée
      contact_email: process.env.CONTACT_EMAIL,
      shipping_level: (ZONES[resume.zone] && ZONES[resume.zone].lulu) || process.env.LULU_SHIPPING_LEVEL || "MAIL", // Pacifique : seul le Priority Mail existe chez Lulu
      line_items: [{
        title: "Je Grandis · édition premium",
        quantity: resume.quantite,
        printable_normalization: {
          pod_package_id: process.env.LULU_POD_PACKAGE_ID,
          interior: { source_url: process.env.LULU_INTERIOR_URL || (process.env.SITE_URL + "/impression/l4hfNhzb4kTigJx4PbHHGmN8/JeGrandis_Premium_interieur_68p.pdf") },
          cover: { source_url: process.env.LULU_COVER_URL || (process.env.SITE_URL + "/impression/l4hfNhzb4kTigJx4PbHHGmN8/JeGrandis_Premium_couverture_V12.pdf") },
        },
      }],
      shipping_address: {
        name: adr.name || c.name, street1: a.line1, street2: a.line2 || undefined, city: a.city,
        postcode: a.postal_code, country_code: a.country,
        // Région envoyée seulement où la poste en a besoin : en France, « IDF » (ajouté par Apple Pay) déclenche une alerte d’adresse chez Lulu.
        state_code: ["US", "CA", "AU", "MX", "BR"].includes(a.country) ? a.state || undefined : undefined,
        phone_number: c.phone || "", email: c.email,
      },
    }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error("création " + r.status + " " + JSON.stringify(j).slice(0, 200));
  return j;
}

// Affiche A3 du vision board : commande créée chez Gelato (impression + expédition).
async function gelato(resume, adr, c, m, quantite) {
  if (!process.env.GELATO_API_KEY || !process.env.GELATO_PRODUCT_UID) throw new Error("réglages Gelato manquants");
  const a = adr.address || {};
  const nom = String(adr.name || c.name || "").trim(), esp = nom.indexOf(" ");
  const cle = "a3-" + (m.vba_l === "en" ? "en" : "fr") + "-" + (m.vba_g === "garcon" ? "garcon" : "fille");
  const r = await fetch((process.env.GELATO_API_BASE || "https://order.gelatoapis.com") + "/v4/orders", {
    method: "POST",
    headers: { "X-API-KEY": process.env.GELATO_API_KEY, "Content-Type": "application/json" },
    body: JSON.stringify({
      orderType: "order",
      orderReferenceId: resume.numero,
      customerReferenceId: resume.email || resume.numero,
      currency: "EUR",
      items: [{
        itemReferenceId: resume.numero + "-VB", productUid: process.env.GELATO_PRODUCT_UID, files: [{ type: "default", url: lienSigne(cle) }], quantity: quantite,
        // Hors France hexagonale (douane, octroi de mer) : notre prix de vente, pour la valeur déclarée.
        // Andy est en franchise de TVA : le prix payé est aussi le prix hors TVA.
        ...((a.country || "FR") !== "FR" ? { retailPriceInclVat: Number(((VB.prix.affiche * quantite) / 100).toFixed(2)) } : {}),
      }],
      shipmentMethodUid: process.env.GELATO_SHIPMENT || "normal",
      shippingAddress: {
        firstName: esp > 0 ? nom.slice(0, esp) : nom, lastName: esp > 0 ? nom.slice(esp + 1) : "-",
        addressLine1: a.line1 || "", addressLine2: a.line2 || "", city: a.city || "", postCode: a.postal_code || "",
        country: a.country || "FR", email: c.email || "", phone: c.phone || "",
      },
    }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error("création " + r.status + " " + JSON.stringify(j).slice(0, 200));
  return j;
}

// E-mail au client : le lien vers ses fichiers (la page de confirmation, qui vérifie le paiement à chaque visite).
async function mailFichiers(resume, sessionId, affiche, enfant = true, adulte = false) {
  if (!process.env.BREVO_API_KEY) throw new Error("BREVO_API_KEY manquante");
  if (!resume.email) throw new Error("e-mail du client absent");
  const site = process.env.SITE_URL || "https://ankrajlamaison.com";
  const lien = site + "/merci.html?commande=" + encodeURIComponent(sessionId);
  const prenom = String(resume.nom || "").trim().split(/\s+/)[0] || "";
  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const quoi = [enfant ? "les planches A3 et A4 de « Mon Vision Board », en français et en anglais, en version fille et garçon, l’exemple rempli et le mode d’emploi" : "",
    adulte ? "le guide « La méthode Ankraj » avec son affiche A3 et ses images à découper" : ""].filter(Boolean).join(", ainsi que ");
  const titre = enfant && adulte ? "Vos fichiers sont prêts" : enfant ? "Votre vision board est prêt" : "La méthode Ankraj est à vous";
  const html = `<!doctype html><html><body style="margin:0;background:#f2e8d5;font-family:Helvetica,Arial,sans-serif;color:#3b2a20">
<div style="max-width:520px;margin:0 auto;padding:40px 24px">
<p style="font-size:12px;letter-spacing:3px;text-transform:uppercase;color:#8a5230;margin:0 0 18px">Ankraj La Maison</p>
<h1 style="font-size:30px;line-height:1.1;margin:0 0 18px;color:#2a1d16">${titre}${prenom ? ", " + esc(prenom) : ""}.</h1>
<p style="font-size:16px;line-height:1.6;margin:0 0 24px">Merci pour votre commande ${esc(resume.numero)}. Vos fichiers vous attendent : ${quoi}.</p>
<p style="margin:0 0 28px"><a href="${lien}" style="display:inline-block;background:#f4b63c;color:#2a1d16;text-decoration:none;font-weight:bold;padding:15px 26px;border-radius:99px">Télécharger mes fichiers</a></p>
${affiche ? '<p style="font-size:15px;line-height:1.6;margin:0 0 20px">Votre affiche A3 part à l’impression : elle vous sera expédiée avec un numéro de suivi.</p>' : ""}
<p style="font-size:14px;line-height:1.6;color:#6e5a4a;margin:0 0 6px">Gardez cet e-mail. Vous pouvez aussi retrouver vos fichiers sur ${site}/fichiers.html avec votre adresse e-mail et votre numéro de commande ${esc(resume.numero)}.</p>
<p style="font-size:14px;line-height:1.6;color:#6e5a4a;margin:0">Une question ? Répondez simplement à ce message.</p>
</div></body></html>`;
  const exp = process.env.MAIL_EXPEDITEUR || "contact@ankrajlamaison.com";
  const r = await fetch((process.env.BREVO_API_BASE || "https://api.brevo.com") + "/v3/smtp/email", {
    method: "POST",
    headers: { "api-key": process.env.BREVO_API_KEY, "Content-Type": "application/json", accept: "application/json" },
    body: JSON.stringify({
      sender: { name: "Ankraj La Maison", email: exp }, replyTo: { email: exp },
      to: [{ email: resume.email, name: resume.nom || undefined }],
      subject: enfant && !adulte ? "Votre vision board Ankraj est prêt" : titre,
      htmlContent: html,
      textContent: titre + ". Téléchargez vos fichiers ici : " + lien + "\nGardez cet e-mail. Vous pouvez aussi retrouver vos fichiers sur " + site + "/fichiers.html avec votre adresse e-mail et votre numéro de commande " + resume.numero + ".",
    }),
  });
  if (!r.ok) throw new Error("Brevo " + r.status);
}

// Enregistre la commande dans Netlify Forms (formulaire « commandes ») → e-mail de notification
async function noter(d) {
  const site = process.env.SITE_URL || "https://ankrajlamaison.com";
  const p = new URLSearchParams({ "form-name": "commandes", ...Object.fromEntries(Object.entries(d).map(([k, v]) => [k, String(v)])) });
  try { await fetch(site + "/", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: p.toString() }); }
  catch (e) { console.error("Netlify Forms", e); }
}

// Utilisé aussi par mes-commandes.js pour relancer une impression Lulu annulée.
exports.lulu = lulu;
