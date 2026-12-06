(function () {
  "use strict";

  var API = ((window.LISTE_CONFIG || {}).apiUrl || "").trim();
  var CADEAUX = window.CADEAUX || [];
  var BUDGETS = [
    { id: "tous", label: "Tous", test: function () { return true; } },
    { id: "lt25", label: "Moins de 25 €", test: function (p) { return p < 25; } },
    { id: "25-50", label: "25 à 50 €", test: function (p) { return p >= 25 && p < 50; } },
    { id: "50-80", label: "50 à 80 €", test: function (p) { return p >= 50 && p < 80; } },
    { id: "gt80", label: "80 € et plus", test: function (p) { return p >= 80; } }
  ];

  var etat = {
    budget: "tous",
    seulementDispo: false,
    reserves: {},          // id -> true (depuis la Google Sheet)
    reservationsActives: false,
    enCours: null          // cadeau ouvert dans la fenêtre
  };

  var $ = function (id) { return document.getElementById(id); };
  var grille = $("grille");
  var fenetre = $("fenetre");

  function prixTexte(p) {
    return p.toFixed(2).replace(".", ",") + " €";
  }

  function estReserve(c) {
    return !!(c.reserve || etat.reserves[c.id]);
  }

  // Favoris d'abord, puis du moins cher au plus cher.
  var tries = CADEAUX.slice().sort(function (a, b) {
    if (!!b.favori !== !!a.favori) return b.favori ? 1 : -1;
    return a.prix - b.prix;
  });

  function lienSur(url) {
    return /^https:\/\//i.test(url) ? url : "#";
  }

  function el(tag, cls, texte) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (texte != null) n.textContent = texte;
    return n;
  }

  function etoile(cls, taille) {
    var svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("width", taille);
    svg.setAttribute("height", taille);
    svg.setAttribute("aria-hidden", "true");
    if (cls) svg.setAttribute("class", cls);
    var use = document.createElementNS("http://www.w3.org/2000/svg", "use");
    use.setAttribute("href", "#etoile");
    svg.appendChild(use);
    return svg;
  }

  function carte(c) {
    var reserve = estReserve(c);
    var art = el("article", "carte" + (reserve ? " reservee" : ""));

    var zone = el("div", "carte-image");
    var img = el("img");
    img.src = c.image;
    img.alt = c.nom;
    img.loading = "lazy";
    zone.appendChild(img);
    if (c.favori) {
      var fav = el("div", "badge-favori");
      fav.appendChild(etoile("", 13));
      fav.appendChild(document.createTextNode("Favori"));
      zone.appendChild(fav);
    }
    if (reserve) zone.appendChild(el("div", "badge-reserve", "Réservé"));
    art.appendChild(zone);

    var corps = el("div", "carte-corps");
    var bout = el("div", "boutique");
    if (c.favori) {
      var em = etoile("etoile-mobile", 12);
      em.setAttribute("aria-label", "Favori");
      em.setAttribute("role", "img");
      em.removeAttribute("aria-hidden");
      bout.appendChild(em);
    }
    bout.appendChild(document.createTextNode(c.boutique));
    corps.appendChild(bout);

    var h2 = el("h2");
    var a = el("a", null, c.nom);
    a.href = lienSur(c.lien);
    a.target = "_blank";
    a.rel = "noopener";
    a.style.color = "inherit";
    a.style.textDecoration = "none";
    h2.appendChild(a);
    corps.appendChild(h2);
    corps.appendChild(el("div", "prix", prixTexte(c.prix)));

    var boutons = el("div", "boutons");
    var voir = el("a", "btn btn-contour", "Voir");
    voir.href = lienSur(c.lien);
    voir.target = "_blank";
    voir.rel = "noopener";
    voir.setAttribute("aria-label", "Voir « " + c.nom + " » en boutique");
    boutons.appendChild(voir);

    var b = el("button", "btn btn-vert");
    b.type = "button";
    if (reserve) {
      b.textContent = "Réservé";
      b.disabled = true;
    } else {
      b.textContent = "Réserver";
      if (!etat.reservationsActives) {
        b.disabled = true;
        b.title = "Réservations indisponibles pour le moment";
      }
      b.addEventListener("click", function () { ouvrir(c); });
    }
    boutons.appendChild(b);
    corps.appendChild(boutons);
    art.appendChild(corps);
    return art;
  }

  function afficher() {
    var budget = BUDGETS.filter(function (x) { return x.id === etat.budget; })[0] || BUDGETS[0];
    var visibles = tries.filter(function (c) {
      return budget.test(c.prix) && (!etat.seulementDispo || !estReserve(c));
    });
    grille.replaceChildren.apply(grille, visibles.map(carte));
    $("vide").hidden = visibles.length > 0;
    $("compte").textContent = visibles.length + (visibles.length > 1 ? " cadeaux" : " cadeau");
    document.querySelectorAll(".puce").forEach(function (p) {
      p.setAttribute("aria-pressed", p.dataset.id === etat.budget ? "true" : "false");
    });
    $("budget-select").value = etat.budget;
  }

  function alerte(msg) {
    var a = $("alerte");
    a.textContent = msg || "";
    a.hidden = !msg;
  }

  // Filtres
  var zoneBudgets = document.querySelector(".budgets");
  BUDGETS.forEach(function (bg) {
    var p = el("button", "puce", bg.label);
    p.type = "button";
    p.dataset.id = bg.id;
    p.addEventListener("click", function () { etat.budget = bg.id; afficher(); });
    zoneBudgets.appendChild(p);
    var opt = el("option", null, bg.label);
    opt.value = bg.id;
    $("budget-select").appendChild(opt);
  });
  // Liste déroulante utilisée à la place des boutons sur petit écran.
  $("budget-select").addEventListener("change", function (e) {
    etat.budget = e.target.value;
    afficher();
  });
  $("seulement-dispo").addEventListener("change", function (e) {
    etat.seulementDispo = e.target.checked;
    afficher();
  });

  // Fenêtre de réservation
  function ouvrir(c) {
    etat.enCours = c;
    $("fenetre-img").src = c.image;
    $("fenetre-nom").textContent = c.nom;
    $("fenetre-prix").textContent = prixTexte(c.prix);
    $("fenetre-erreur").hidden = true;
    $("confirmer").disabled = false;
    $("confirmer").textContent = "Confirmer la réservation";
    $("prenom").value = "";
    fenetre.showModal();
    $("prenom").focus();
  }
  $("annuler").addEventListener("click", function () { fenetre.close(); });

  $("formulaire").addEventListener("submit", function (e) {
    e.preventDefault();
    var c = etat.enCours;
    var nom = $("prenom").value.trim();
    if (!c || !nom) { $("prenom").focus(); return; }
    var bouton = $("confirmer");
    bouton.disabled = true;
    bouton.textContent = "Réservation…";
    $("fenetre-erreur").hidden = true;

    // text/plain évite la requête préalable CORS, que Google Apps Script ne gère pas.
    fetch(API, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ id: c.id, name: nom })
    })
      .then(function (r) { return r.json(); })
      .then(function (rep) {
        if (rep && rep.reserved) majReserves(rep.reserved);
        if (rep && rep.ok) {
          fenetre.close();
          afficher();
          alerte("Merci " + nom + " ! « " + c.nom + " » est réservé.");
        } else if (rep && rep.error === "already") {
          fenetre.close();
          afficher();
          alerte("Oups, quelqu'un vient de réserver « " + c.nom + " ». Choisissez un autre cadeau !");
        } else {
          throw new Error("refus");
        }
      })
      .catch(function () {
        $("fenetre-erreur").textContent = "La réservation n'a pas pu être enregistrée. Vérifiez votre connexion et réessayez.";
        $("fenetre-erreur").hidden = false;
        bouton.disabled = false;
        bouton.textContent = "Réessayer";
      });
  });

  function majReserves(ids) {
    etat.reserves = {};
    (ids || []).forEach(function (id) { etat.reserves[String(id)] = true; });
  }

  // Chargement des réservations
  afficher();
  if (!API) {
    alerte("Les réservations ne sont pas encore activées sur cette liste.");
    document.body.dataset.pret = "1";
  } else {
    var controle = new AbortController();
    var minuteur = setTimeout(function () { controle.abort(); }, 12000);
    fetch(API, { signal: controle.signal })
      .then(function (r) { return r.json(); })
      .then(function (rep) {
        if (!rep || !rep.ok) throw new Error("réponse");
        majReserves(rep.reserved);
        etat.reservationsActives = true;
        alerte("");
        afficher();
      })
      .catch(function () {
        alerte("Impossible de charger les réservations pour le moment. La liste reste consultable ; réessayez un peu plus tard pour réserver.");
      })
      .finally(function () {
        clearTimeout(minuteur);
        document.body.dataset.pret = "1";
      });
  }
})();
