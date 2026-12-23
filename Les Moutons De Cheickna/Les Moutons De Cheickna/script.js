// Mémoire du navigateur (panier et favoris)
const lire = cle => { try { return JSON.parse(localStorage.getItem(cle)) || []; } catch { return []; } };
const garder = (cle, valeur) => { try { localStorage.setItem(cle, JSON.stringify(valeur)); } catch {} };

let animaux = [], filtre = "tous";
let panier = lire("panier"), favoris = lire("favoris");

const $ = id => document.getElementById(id);
const fcfa = n => Number(n).toLocaleString("fr-FR") + " FCFA";
const sur = t => String(t ?? "").replace(/[&<>"']/g, c => "&#" + c.charCodeAt(0) + ";");
const statuts = { disponible: "Disponible", reserve: "Réservé", vendu: "Vendu" };
const genres = { mouton: "Mouton", cabri: "Cabri", boeuf: "Bœuf", chameau: "Chameau" };
const trouver = id => animaux.find(a => a.id === id);
const badge = a => `<span class="badge ${a.statut}">${statuts[a.statut]}</span>`;
const nombre = n => Number(n).toLocaleString("fr-FR");
const detailsBete = a => [a.age, a.poids_kg ? a.poids_kg + " kg" : ""].filter(Boolean).join(", ");
const icone = d => `<svg class="i" viewBox="0 0 24 24">${d}</svg>`;
const ICONE = {
  coeur: icone('<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10Z"/>'),
  panier: icone('<path d="M5 8h14l-1 12H6L5 8Z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/>'),
  corbeille: icone('<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>')
};
// Photo de l'animal, ou un motif avec le nom du type s'il n'y a pas encore de photo
const image = a => a.photos && a.photos[0]
  ? `<img class="photo" src="${sur(a.photos[0])}" alt="${sur(a.nom)}" loading="lazy">`
  : `<div class="sans-photo">${genres[a.type] || "Animal"}</div>`;

function voir(id) {
  document.body.classList.remove("menu");
  document.querySelectorAll("main > section").forEach(s => s.hidden = s.id !== id);
  scrollTo({ top: 0, behavior: "instant" });
}

function allerA(id) {
  document.body.classList.remove("menu");
  if (id !== "contact") voir("accueil");
  $(id).scrollIntoView();
}

function menu() {
  const ouvert = document.body.classList.toggle("menu");
  document.querySelector(".burger").setAttribute("aria-expanded", ouvert);
}

let minuteur;
function dire(texte) {
  $("message").textContent = texte;
  $("message").hidden = false;
  clearTimeout(minuteur);
  minuteur = setTimeout(() => $("message").hidden = true, 2500);
}

// ---------- Catalogue ----------
const squelettes = () => Array(4).fill('<div class="carte sk"><div class="vitrine"></div><div class="ligne-sk"></div><div class="ligne-sk" style="width:40%"></div></div>').join("");

async function charger() {
  if (!animaux.length) $("liste").innerHTML = squelettes();
  if (!connecte) {
    $("info").textContent = "Le site n'est pas encore relié à la base de données.";
  } else {
    const { data, error } = await db.from("animaux").select("*").order("cree_le", { ascending: false });
    if (error) { $("liste").innerHTML = ""; $("info").textContent = "Impossible de charger les animaux (" + error.message + "). Vérifiez la connexion et réessayez."; return; }
    animaux = data;
    $("info").textContent = data.length ? "" : "Aucun animal pour le moment.";
  }
  // On retire du panier ce qui n'est plus disponible
  panier = panier.filter(id => trouver(id)?.statut === "disponible");
  majPanier();
  afficher();
  vedette();
}

// Le dernier animal disponible est mis en avant en haut de la page
function vedette() {
  const a = animaux.find(x => x.statut === "disponible");
  const cadre = $("vedette");
  if (!a) return; // on garde l'arche vide avec son message
  cadre.dataset.id = a.id;
  cadre.innerHTML = `<div class="arche">${a.photos && a.photos[0] ? `<img src="${sur(a.photos[0])}" alt="${sur(a.nom)}">` : `<span>${genres[a.type] || "Animal"}</span>`}</div>
    <div class="legende"><small>Dernier arrivé</small><b>${sur(a.nom)}</b><span class="prix">${fcfa(a.prix)}</span></div>`;
}
function vedetteOuvrir() { const id = $("vedette").dataset.id; if (id) ouvrirFiche(id); else allerA("catalogue"); }

function afficher() {
  const mot = $("recherche").value.trim().toLowerCase(), tri = $("tri").value;
  const liste = animaux.filter(a =>
    (filtre === "tous" || (filtre === "favoris" ? favoris.includes(a.id) : a.type === filtre)) &&
    a.nom.toLowerCase().includes(mot) &&
    (!$("dispo").checked || a.statut === "disponible"));
  if (tri !== "recent") liste.sort((a, b) => tri === "moins" ? a.prix - b.prix : b.prix - a.prix);
  // Compteurs sur les onglets
  document.querySelectorAll(".puce").forEach(p => {
    const t = p.dataset.type;
    p.querySelector(".nb").textContent = t === "tous" ? animaux.length : t === "favoris" ? animaux.filter(a => favoris.includes(a.id)).length : animaux.filter(a => a.type === t).length;
  });
  $("nombre").textContent = animaux.length ? liste.length + (liste.length > 1 ? " animaux" : " animal") : "";
  $("liste").innerHTML = liste.map(a => `<article class="carte ${a.statut}">
    <button class="vitrine" onclick="ouvrirFiche('${a.id}')" aria-label="Voir ${sur(a.nom)}">
      ${image(a)}${badge(a)}<span class="etiquette">${nombre(a.prix)}<small>FCFA</small></span>
    </button>
    <button class="coeur ${favoris.includes(a.id) ? "actif" : ""}" onclick="favori('${a.id}')" aria-label="${favoris.includes(a.id) ? "Retirer des favoris" : "Ajouter aux favoris"}">${ICONE.coeur}</button>
    <div class="corps">
      <span class="genre">${genres[a.type] || ""}</span>
      <h3><button onclick="ouvrirFiche('${a.id}')">${sur(a.nom)}</button></h3>
      <p class="meta">${sur(detailsBete(a))}</p>
      <button class="contour" onclick="ajouter('${a.id}')" ${a.statut === "disponible" ? "" : "disabled"}>${ICONE.panier} ${a.statut === "disponible" ? "Ajouter au panier" : statuts[a.statut]}</button>
    </div></article>`).join("") || (animaux.length ? "<p>Aucun animal ne correspond à votre recherche.</p>" : "");
}

document.querySelectorAll(".puce").forEach(b => b.onclick = () => {
  filtre = b.dataset.type;
  document.querySelectorAll(".puce").forEach(p => p.classList.toggle("actif", p === b));
  afficher();
});

function favori(id) {
  favoris = favoris.includes(id) ? favoris.filter(x => x !== id) : [...favoris, id];
  garder("favoris", favoris);
  afficher();
}

function ouvrirFiche(id) {
  const a = trouver(id), libre = a.statut === "disponible";
  const texte = encodeURIComponent(`Bonjour, je suis intéressé par : ${a.nom} (${fcfa(a.prix)}).`);
  const photos = a.photos || [];
  $("detail").innerHTML = `<div class="fiche"><div>
    <div class="fiche-photo" id="grandePhoto">${image(a)}</div>
    ${photos.length > 1 ? `<div class="miniatures">${photos.map((p, i) => `<button class="${i ? "" : "actif"}" onclick="changerPhoto(this)" data-src="${sur(p)}" aria-label="Photo ${i + 1}"><img src="${sur(p)}" alt=""></button>`).join("")}</div>` : ""}
    </div><div>
    ${badge(a)}<h2>${sur(a.nom)}</h2><p class="prix">${fcfa(a.prix)}</p>
    <dl class="specs">
      <div><dt>Type</dt><dd>${genres[a.type] || ""}</dd></div>
      <div><dt>Âge</dt><dd>${sur(a.age || "Non précisé")}</dd></div>
      <div><dt>Poids estimé</dt><dd>${a.poids_kg ? a.poids_kg + " kg" : "Non précisé"}</dd></div>
    </dl>
    ${a.description ? `<p>${sur(a.description)}</p>` : ""}
    <div class="ligne" style="margin-top:20px">
      <button class="or" onclick="ajouter('${a.id}'); passerCaisse()" ${libre ? "" : "disabled"}>Commander maintenant</button>
      <button class="contour" onclick="ajouter('${a.id}')" ${libre ? "" : "disabled"}>${ICONE.panier} Ajouter au panier</button>
    </div>
    <p style="margin-top:16px"><a class="lien" href="https://wa.me/2250777878757?text=${texte}">Poser une question sur WhatsApp</a></p>
    </div></div>`;
  voir("fiche");
}

function changerPhoto(bouton) {
  $("grandePhoto").innerHTML = `<img src="${bouton.dataset.src}" alt="">`;
  document.querySelectorAll(".miniatures button").forEach(b => b.classList.toggle("actif", b === bouton));
}

// ---------- Panier ----------
const total = () => panier.reduce((s, id) => s + (trouver(id)?.prix || 0), 0);

function majPanier() {
  if (animaux.length) panier = panier.filter(id => trouver(id));
  garder("panier", panier);
  $("compteur").textContent = panier.length;
}

function ajouter(id) {
  if (panier.includes(id)) return dire("Déjà dans votre panier");
  panier.push(id);
  majPanier();
  dire("Ajouté au panier");
}

function retirer(id) {
  panier = panier.filter(x => x !== id);
  majPanier();
  ouvrirPanier();
}

const lotHtml = a => `<div class="lot">
  <div class="lot-photo">${image(a)}</div>
  <div class="lot-texte"><b>${sur(a.nom)}</b><small>${genres[a.type] || ""}${detailsBete(a) ? ", " + sur(detailsBete(a)) : ""}</small><div class="prix" style="font-size:1.05rem;margin-top:4px">${fcfa(a.prix)}</div></div>
  <button class="lien" onclick="retirer('${a.id}')" aria-label="Retirer ${sur(a.nom)} du panier">${ICONE.corbeille} Retirer</button></div>`;

function ouvrirPanier() {
  majPanier();
  $("contenu").innerHTML = panier.length
    ? `<div class="deux"><div>${panier.map(id => lotHtml(trouver(id))).join("")}</div>
      <aside class="recap"><h3>Récapitulatif</h3>
        <div class="recap-ligne"><span>${panier.length} ${panier.length > 1 ? "animaux" : "animal"}</span><span>${fcfa(total())}</span></div>
        <div class="recap-total"><span>Total</span><span class="prix">${fcfa(total())}</span></div>
        <button class="large or" onclick="passerCaisse()">Passer la commande</button>
        <small>Les frais de livraison sont confirmés avec vous sur WhatsApp.</small></aside></div>`
    : `<div class="vide"><p>Votre panier est vide.</p><button onclick="allerA('catalogue')">Voir les animaux</button></div>`;
  voir("panier");
}

function passerCaisse() {
  if (!panier.length) return;
  $("resume").innerHTML = `<h3>Votre commande</h3>` +
    panier.map(id => `<div class="recap-ligne"><span>${sur(trouver(id).nom)}</span><span>${fcfa(trouver(id).prix)}</span></div>`).join("") +
    `<div class="recap-total"><span>Total</span><span class="prix">${fcfa(total())}</span></div>
     <small>La bête est réservée pour vous dès que vous validez.</small>`;
  voir("commande");
}

// Affiche quartier/ville seulement pour une livraison
function majReception() {
  const livraison = $("formCommande").reception.value === "livraison";
  $("zoneLivraison").hidden = !livraison;
  $("formCommande").quartier.required = livraison;
  $("formCommande").ville.required = livraison;
  $("libPaiement").textContent = livraison ? "Payer à la livraison" : "Payer sur place";
  $("detPaiement").textContent = livraison ? "Vous réglez en main propre quand la bête arrive." : "Vous réglez en main propre quand vous venez la chercher.";
}

$("formCommande").onsubmit = async e => {
  e.preventDefault();
  const f = e.target, bouton = f.querySelector("button"), mode = f.mode.value, reception = f.reception.value;
  const faites = [], ratees = [];
  bouton.disabled = true;
  for (const id of [...panier]) {
    const a = trouver(id);
    const { data, error } = await db.rpc("passer_commande", {
      p_animal_id: id, p_nom: f.nom.value, p_telephone: f.tel.value, p_reception: reception,
      p_quartier: reception === "livraison" ? f.quartier.value : null,
      p_ville: reception === "livraison" ? f.ville.value : null, p_mode: mode });
    if (error) ratees.push(a.nom + " (" + error.message + ")");
    else faites.push({ nom: a.nom, numero: data[0].numero, montant: data[0].montant });
  }
  bouton.disabled = false;
  if (!faites.length) return alert("Commande impossible : " + ratees.join(", "));
  const somme = faites.reduce((s, c) => s + c.montant, 0);
  const lignes = faites.map(c => `N° ${c.numero} : ${c.nom}, ${fcfa(c.montant)}`);
  const retrait = reception === "retrait";
  const paiement = mode === "en_ligne" ? "en ligne (à effectuer)" : retrait ? "sur place" : "à la livraison";
  const lieu = retrait ? "Je viens chercher sur place" : `Livraison : ${f.quartier.value.trim()}, ${f.ville.value.trim()}`;
  $("recu").innerHTML = faites.map(c => `<div class="recap-ligne"><span>N° ${c.numero}, ${sur(c.nom)}</span><span>${fcfa(c.montant)}</span></div>`).join("") +
    `<div class="recap-total"><span>Total</span><span class="prix">${fcfa(somme)}</span></div>
     <p style="margin:0">${sur(lieu)}.</p><p style="margin:4px 0 0">Paiement ${paiement}.</p>` +
    (mode === "en_ligne" ? `<p style="margin:8px 0 0;color:var(--gris)">Le vendeur vous enverra les instructions de paiement sur WhatsApp.</p>` : "") +
    (ratees.length ? `<p style="margin:12px 0 0;color:var(--brique)">Non commandé (plus disponible) : ${sur(ratees.join(", "))}</p>` : "");
  const lienWa = "https://wa.me/2250777878757?text=" + encodeURIComponent(
    `Bonjour, voici ma commande :\n${lignes.join("\n")}\nTotal : ${fcfa(somme)}\n${lieu}\nPaiement ${paiement}\nNom : ${f.nom.value.trim()}\nTéléphone : ${f.tel.value.trim()}`);
  $("lienWa").href = lienWa;
  panier = [];
  majPanier();
  f.reset();
  majReception();
  voir("merci");
  // WhatsApp s'ouvre tout seul avec la commande déjà écrite : il reste à appuyer sur Envoyer
  setTimeout(() => { location.href = lienWa; }, 1800);
  charger();
};

// ---------- Logo ----------
function afficherLogo(url) {
  const img = $("logo");
  img.onload = () => { img.hidden = false; $("logoDefaut").hidden = true; };
  // Sans logo en ligne, on cherche le fichier logo.png du dossier
  img.onerror = () => { if (!img.src.endsWith("/logo.png")) img.src = "logo.png"; };
  img.src = url;
}
const logoEnLigne = () => db.storage.from("animaux").getPublicUrl("logo").data.publicUrl + "?v=" + Date.now();

afficherLogo(connecte ? logoEnLigne() : "logo.png");
charger();