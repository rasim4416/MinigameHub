import type { Nationality } from "../types";

export const NATIONALITIES: Record<Nationality, { name: string; adjective: string }> = {
  TR: { name: "Türkiye", adjective: "Türk" },
  IT: { name: "İtalya", adjective: "İtalyan" },
  ES: { name: "İspanya", adjective: "İspanyol" },
  FR: { name: "Fransa", adjective: "Fransız" },
  EN: { name: "İngiltere", adjective: "İngiliz" },
};

export const NAME_POOLS: Record<Nationality, { first: readonly string[]; last: readonly string[] }> = {
  TR: {
    first: [
      "Ahmet", "Mehmet", "Mustafa", "Ali", "Hüseyin", "Hasan", "İbrahim", "Murat", "Emre", "Burak",
      "Serkan", "Oğuz", "Kerem", "Arda", "Cenk", "Selim", "Okan", "Volkan", "Tolga", "Umut",
      "Barış", "Caner", "Efe", "Furkan", "Gökhan", "Halil", "İsmail", "Kaan", "Kaya", "Mert",
      "Onur", "Ozan", "Ramazan", "Salih", "Sinan", "Taylan", "Tuncay", "Uğur", "Yasin", "Yusuf",
      "Batuhan", "Berkay", "Doğukan", "Enes", "Eren", "Ferdi", "Hakan", "Orkun", "Semih", "Yiğit",
      "Alper", "Bora", "Can", "Deniz", "Emir", "Kadir", "Levent", "Necip", "Rıdvan", "Zeki",
    ],
    last: [
      "Yılmaz", "Kaya", "Demir", "Şahin", "Çelik", "Yıldız", "Yıldırım", "Öztürk", "Aydın", "Özdemir",
      "Arslan", "Doğan", "Kılıç", "Aslan", "Çetin", "Kara", "Koç", "Kurt", "Özkan", "Şimşek",
      "Polat", "Korkmaz", "Erdem", "Güneş", "Aksoy", "Bulut", "Tekin", "Ateş", "Bozkurt", "Kaplan",
      "Toprak", "Uçar", "Akın", "Sarı", "Taş", "Ekinci", "Duman", "Keskin", "Tuncer", "Ünal",
      "Erdoğdu", "Karaca", "Güler", "Soylu", "Yalçın", "Coşkun", "Turan", "Başaran", "Akgül", "Kocaman",
      "Altıntaş", "Durmaz", "Gündoğdu", "Karakaya", "Önal", "Sezer", "Tosun", "Uysal", "Yavuz", "Zengin",
    ],
  },
  IT: {
    first: [
      "Alessandro", "Andrea", "Antonio", "Carlo", "Daniele", "Davide", "Emanuele", "Fabio", "Federico", "Filippo",
      "Francesco", "Gabriele", "Giacomo", "Gianluca", "Giorgio", "Giovanni", "Giuseppe", "Leonardo", "Lorenzo", "Luca",
      "Marco", "Matteo", "Mattia", "Michele", "Nicola", "Paolo", "Pietro", "Riccardo", "Roberto", "Salvatore",
      "Simone", "Stefano", "Tommaso", "Valerio", "Vincenzo", "Alberto", "Bruno", "Claudio", "Dario", "Enrico",
      "Fausto", "Guido", "Ivan", "Luigi", "Massimo", "Nico", "Raffaele", "Sergio", "Ugo", "Vittorio",
    ],
    last: [
      "Rossi", "Russo", "Ferrari", "Esposito", "Bianchi", "Romano", "Colombo", "Ricci", "Marino", "Greco",
      "Bruno", "Gallo", "Conti", "De Luca", "Mancini", "Costa", "Giordano", "Rizzo", "Lombardi", "Moretti",
      "Barbieri", "Fontana", "Santoro", "Mariani", "Rinaldi", "Caruso", "Ferrara", "Galli", "Martini", "Leone",
      "Longo", "Gentile", "Martinelli", "Vitale", "Lombardo", "Serra", "Coppola", "De Santis", "D'Angelo", "Marchetti",
      "Parisi", "Villa", "Conte", "Ferraro", "Ferri", "Fabbri", "Bianco", "Marini", "Grasso", "Valentini",
    ],
  },
  ES: {
    first: [
      "Alejandro", "Álvaro", "Adrián", "Andrés", "Antonio", "Carlos", "Daniel", "David", "Diego", "Eduardo",
      "Enrique", "Fernando", "Francisco", "Gonzalo", "Hugo", "Ignacio", "Iker", "Javier", "Jesús", "Jorge",
      "José", "Juan", "Luis", "Manuel", "Marcos", "Mario", "Miguel", "Nicolás", "Óscar", "Pablo",
      "Pedro", "Rafael", "Raúl", "Roberto", "Rodrigo", "Rubén", "Santiago", "Sergio", "Unai", "Víctor",
      "Aitor", "Borja", "Dani", "Gerard", "Iván", "Joaquín", "Marc", "Pau", "Samuel", "Xavi",
    ],
    last: [
      "García", "Rodríguez", "González", "Fernández", "López", "Martínez", "Sánchez", "Pérez", "Gómez", "Martín",
      "Jiménez", "Ruiz", "Hernández", "Díaz", "Moreno", "Muñoz", "Álvarez", "Romero", "Alonso", "Gutiérrez",
      "Navarro", "Torres", "Domínguez", "Vázquez", "Ramos", "Gil", "Ramírez", "Serrano", "Blanco", "Molina",
      "Morales", "Suárez", "Ortega", "Delgado", "Castro", "Ortiz", "Rubio", "Marín", "Sanz", "Iglesias",
      "Núñez", "Medina", "Garrido", "Cortés", "Castillo", "Santos", "Lozano", "Guerrero", "Cano", "Prieto",
    ],
  },
  FR: {
    first: [
      "Antoine", "Alexandre", "Baptiste", "Benjamin", "Clément", "Damien", "Étienne", "Florian", "François", "Guillaume",
      "Hugo", "Julien", "Kévin", "Lucas", "Louis", "Mathieu", "Maxime", "Nicolas", "Olivier", "Pierre",
      "Quentin", "Raphaël", "Romain", "Sébastien", "Théo", "Thomas", "Valentin", "Vincent", "Yann", "Adrien",
      "Arthur", "Bastien", "Cédric", "Dylan", "Enzo", "Fabien", "Gaël", "Jérémy", "Jordan", "Loïc",
      "Mathis", "Nathan", "Paul", "Rémi", "Samuel", "Sofiane", "Tristan", "Victor", "Wilfried", "Yohan",
    ],
    last: [
      "Martin", "Bernard", "Dubois", "Thomas", "Robert", "Richard", "Petit", "Durand", "Leroy", "Moreau",
      "Simon", "Laurent", "Lefebvre", "Michel", "Garcia", "David", "Bertrand", "Roux", "Vincent", "Fournier",
      "Morel", "Girard", "André", "Lefèvre", "Mercier", "Dupont", "Lambert", "Bonnet", "François", "Martinez",
      "Legrand", "Garnier", "Faure", "Rousseau", "Blanc", "Guérin", "Muller", "Henry", "Roussel", "Nicolas",
      "Perrin", "Morin", "Mathieu", "Clément", "Gauthier", "Dumont", "Lopez", "Fontaine", "Chevalier", "Robin",
    ],
  },
  EN: {
    first: [
      "Jack", "Harry", "James", "Oliver", "Charlie", "Thomas", "George", "William", "Joshua", "Daniel",
      "Samuel", "Joseph", "Matthew", "Ryan", "Luke", "Callum", "Lewis", "Jordan", "Adam", "Liam",
      "Ben", "Connor", "Dominic", "Ethan", "Freddie", "Harvey", "Jamie", "Kieran", "Marcus", "Nathan",
      "Owen", "Reece", "Scott", "Tyler", "Aaron", "Alfie", "Archie", "Bradley", "Declan", "Elliot",
      "Jake", "Jesse", "Kyle", "Mason", "Phil", "Rhys", "Sam", "Toby", "Trent", "Wayne",
    ],
    last: [
      "Smith", "Jones", "Taylor", "Brown", "Williams", "Wilson", "Johnson", "Davies", "Robinson", "Wright",
      "Thompson", "Evans", "Walker", "White", "Roberts", "Green", "Hall", "Wood", "Jackson", "Clarke",
      "Patel", "Hill", "Harris", "Turner", "Cooper", "Ward", "Morris", "Baker", "King", "Lee",
      "Harrison", "Morgan", "Allen", "James", "Scott", "Phillips", "Watson", "Davis", "Parker", "Bennett",
      "Price", "Griffiths", "Young", "Mitchell", "Kelly", "Cook", "Carter", "Richardson", "Bailey", "Collins",
    ],
  },
};
