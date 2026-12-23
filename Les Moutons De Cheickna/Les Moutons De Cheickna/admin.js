let animaux = [], commandes = [];

const $ = id => document.getElementById(id);
const fcfa = n => Number(n).toLocaleString("fr-FR") + " FCFA";
const sur = t => String(t ?? "").replace(/[&<>"']/g, c => "&#" + c.charCodeAt(0) + ";");
const statuts = { disponible: "Disponible", reserve: "Réservé", vendu: "Vendu" };
const trouver = id => animaux.find(a => a.id === id);
const badge = a => `<span class="badge ${a.statut}">${statuts[a.statut]}</span>`;

function voir(id) {
  document.querySelectorAll("main > section").forEach(s => s.hidden = s.id !== id);
}

let minuteur;
function dire(texte) {
  $("message").textContent = texte;
  $("message").hidden = false;
  clearTimeout(minuteur);
  minuteur = setTimeout(() => $("message").hidden = true, 2500);
}

$("formConnexion").onsubmit = async e => {
  e.preventDefault();
  const { error } = await db.auth.signInWithPassword({ email: e.target.email.value, password: e.target.mdp.value });
  if (error) return alert("E-mail ou mot de passe incorrect.");
  e.target.reset();
  ouvrirGestion();
};

async function ouvrirGestion() {
  const { data } = await db.rpc("est_admin");
  if (!data) { await db.auth.signOut(); return alert("Ce compte n'est pas propriétaire."); }
  voir("gestion");
  actualiser();
}

async function deconnecter() { await db.auth.signOut(); voir("connexion"); }

async function actualiser() {
  const liste = await db.from("animaux").select("*").order("cree_le", { ascending: false });
  if (liste.error) return alert(liste.error.message);
  animaux = liste.data;
  const { data, error } = await db.from("commandes").select("*, animaux(nom)").order("cree_le", { ascending: false });
  if (error) return alert(error.message);
  commandes = data;
  const encaisse = data.filter(c => c.etat_paiement === "paye").reduce((s, c) => s + c.montant, 0);
  $("stats").innerHTML = [
    ["Animaux disponibles", animaux.filter(a => a.statut === "disponible").length],
    ["Nouvelles commandes", data.filter(c => c.statut === "nouvelle").length],
    ["Total encaissé", fcfa(encaisse)]
  ].map(([titre, valeur]) => `<div class="bloc">${titre}<br><span class="prix">${valeur}</span></div>`).join("");
  listerCommandes();
  $("mesAnimaux").innerHTML = animaux.map(a => `<div class="bloc ligne"><b>${sur(a.nom)}</b>${fcfa(a.prix)} ${badge(a)}
    <button onclick="modifier('${a.id}')">Modifier</button>
    <button class="contour" onclick="supprimer('${a.id}')">Supprimer</button></div>`).join("");
}

function listerCommandes() {
  const choix = $("filtreCommandes").value;
  $("commandes").innerHTML = commandes.filter(c => !choix || c.statut === choix).map(c => {
    const ouverte = c.statut === "nouvelle" || c.statut === "confirmee";
    return `<div class="bloc"><b>N° ${c.numero} · ${sur(c.animaux?.nom)}</b><br>
      ${sur(c.client_nom)} · <a href="tel:${sur(c.telephone)}">${sur(c.telephone)}</a><br>${c.reception === "retrait" ? "<b>Vient chercher sur place</b>" : "<b>Livraison :</b> " + sur(c.adresse)}<br>
      <span class="prix">${fcfa(c.montant)}</span><br>
      ${c.mode_paiement === "en_ligne" ? "En ligne" : "À la livraison"} · paiement : ${c.etat_paiement} · commande : ${c.statut}
      <div class="ligne">
        ${c.statut === "nouvelle" ? `<button onclick="majCommande('${c.id}',{statut:'confirmee'})">Confirmer</button>` : ""}
        ${c.etat_paiement === "en_attente" && c.statut !== "annulee" ? `<button class="contour" onclick="majCommande('${c.id}',{etat_paiement:'paye'})">Paiement reçu</button>` : ""}
        ${ouverte ? `<button class="contour" onclick="majCommande('${c.id}',{statut:'livree'})">Livrée</button>
        <button class="contour" onclick="majCommande('${c.id}',{statut:'annulee'})">Annuler</button>` : ""}
      </div></div>`;
  }).join("") || "<p>Aucune commande.</p>";
}

async function majCommande(id, changement) {
  if (!confirm("Confirmer cette action ?")) return;
  const { error } = await db.from("commandes").update(changement).eq("id", id);
  if (error) alert(error.message);
  actualiser();
}

// Réduit la photo avant l'envoi (connexion lente)
async function reduire(fichier) {
  const img = await createImageBitmap(fichier);
  const r = Math.min(1, 1200 / Math.max(img.width, img.height));
  const c = document.createElement("canvas");
  c.width = img.width * r; c.height = img.height * r;
  c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
  return new Promise(ok => c.toBlob(ok, "image/jpeg", 0.8));
}

$("formAnimal").onsubmit = async e => {
  e.preventDefault();
  const f = e.target, bouton = f.querySelector("button");
  const id = f.elements.id.value;
  const animal = { nom: f.elements.nom.value, type: f.type.value, prix: Number(f.prix.value),
    age: f.age.value || null, poids_kg: Number(f.poids.value) || null, description: f.description.value };
  bouton.disabled = true;
  try {
    if (f.photo.files[0]) {
      const chemin = Date.now() + ".jpg";
      const envoi = await db.storage.from("animaux").upload(chemin, await reduire(f.photo.files[0]), { contentType: "image/jpeg" });
      if (envoi.error) throw envoi.error;
      animal.photos = [db.storage.from("animaux").getPublicUrl(chemin).data.publicUrl];
    }
    const { error } = id ? await db.from("animaux").update(animal).eq("id", id)
                         : await db.from("animaux").insert(animal);
    if (error) throw error;
    viderForm();
    await actualiser();
    dire("Enregistré ✓");
  } catch (err) { alert("Erreur : " + err.message); }
  bouton.disabled = false;
};

function modifier(id) {
  const a = trouver(id), f = $("formAnimal");
  viderForm();
  f.elements.id.value = a.id; f.elements.nom.value = a.nom; f.type.value = a.type; f.prix.value = a.prix;
  f.age.value = a.age || ""; f.poids.value = a.poids_kg || ""; f.description.value = a.description || "";
  $("titreForm").textContent = "Modifier " + a.nom;
  f.scrollIntoView();
}

function viderForm() {
  $("formAnimal").reset();
  $("formAnimal").elements.id.value = "";
  $("titreForm").textContent = "Ajouter un animal";
}

async function supprimer(id) {
  if (!confirm("Supprimer cet animal ?")) return;
  const { error } = await db.from("animaux").delete().eq("id", id);
  if (error) alert("Suppression impossible : cet animal a peut-être déjà une commande.");
  actualiser();
}

async function envoyerLogo(champ) {
  const fichier = champ.files[0];
  if (!fichier) return;
  if (fichier.size > 2000000) return alert("Image trop lourde (2 Mo maximum).");
  const { error } = await db.storage.from("animaux").upload("logo", fichier, { upsert: true, contentType: fichier.type });
  champ.value = "";
  if (error) return alert("Erreur : " + error.message);
  dire("Logo enregistré ✓");
}

// Si le propriétaire est déjà connecté, on ouvre directement le tableau de bord
async function demarrer() {
  if (!connecte) {
    $("info").textContent = "Remplis d'abord config.js avec l'URL et la clé Supabase.";
    $("formConnexion").hidden = true;
    return;
  }
  const { data } = await db.auth.getSession();
  if (data.session) ouvrirGestion();
}
demarrer();