import React, { useState, useEffect, useMemo, useRef } from 'react';
import { initializeApp } from 'firebase/app';
import { getAuth, signInAnonymously, signInWithCustomToken, onAuthStateChanged } from 'firebase/auth';
import { getFirestore, doc, setDoc, deleteDoc, collection, onSnapshot } from 'firebase/firestore';
import { BookOpen, Target, AlertTriangle, CheckCircle, XCircle, ChevronRight, ChevronLeft, RotateCcw, Home, Award, Clock, Timer, MessageCircle, X, Send, Bot, User, Sparkles } from 'lucide-react';

// ==========================================
// 1. Firebase Initialization & Config
// ==========================================
const firebaseConfigStr = typeof __firebase_config !== 'undefined' ? __firebase_config : '{}';
let firebaseConfig = {};
try {
  firebaseConfig = JSON.parse(firebaseConfigStr);
} catch (e) {
  console.error("Invalid Firebase config", e);
}

const appId = typeof __app_id !== 'undefined' ? __app_id : 'java-bronze-app';

// ==========================================
// 1.5 Local Storage Fallback (GitHub Pages版)
// Firebase未設定時は、苦手問題リストをブラウザ内に保存する。
// Gemini APIキーは利用者自身のものをブラウザ内にのみ保存する。
// ==========================================
const LS_WRONG_KEY = 'javabronze_wrong_ids';
const LS_API_KEY = 'javabronze_gemini_api_key';
const loadWrongIds = () => {
  try { return JSON.parse(localStorage.getItem(LS_WRONG_KEY) || '[]'); } catch (e) { return []; }
};
const saveWrongIds = (ids) => {
  try { localStorage.setItem(LS_WRONG_KEY, JSON.stringify(ids)); } catch (e) {}
};

let app, auth, db;
if (Object.keys(firebaseConfig).length > 0) {
  try {
    app = initializeApp(firebaseConfig);
    auth = getAuth(app);
    db = getFirestore(app);
  } catch (e) {
    console.error("Firebase initialization failed", e);
  }
}

// ==========================================
// 2. Question Database (Mock Data)
// ==========================================
const QUESTIONS = [
  {
    id: 1,
    category: 'クラスとオブジェクト',
    questionText: '次の Book クラスのインスタンスを生成するコードとして正しいものを選んでください。',
    codeSnippet: 'public class Book {\n  private String title;\n  private String author;\n  private int year;\n\n  public Book(String title, String author, int year) {\n    this.title = title;\n    this.author = author;\n    this.year = year;\n  }\n}',
    options: [
      'Book myBook = new Book();',
      'Book myBook = new Book("Java Basics", "John Doe");',
      'Book myBook = new Book("Java Basics", "John Doe", 2022, "Extra Parameter");',
      'Book myBook = new Book("Java Basics", "John Doe", 2022);'
    ],
    correctAnswers: [3],
    isMultipleChoice: false,
    explanation: 'Bookクラスには引数が3つ（title, author, year）のコンストラクタのみが定義されています。引数なし（デフォルトコンストラクタは生成されない）、引数不足、引数過多の場合はすべてコンパイルエラーとなります。'
  },
  {
    id: 2,
    category: 'インタフェース',
    questionText: 'インタフェース内で定義されるメソッドの特性について、正しい記述を選んでください。',
    codeSnippet: null,
    options: [
      'デフォルトで private かつ abstract である',
      'デフォルトで public かつ abstract である',
      'デフォルトで protected かつ abstract である',
      'デフォルトで public かつ final である'
    ],
    correctAnswers: [1],
    isMultipleChoice: false,
    explanation: 'インタフェース内のメソッドは、デフォルトで public かつ abstract です。つまり、インタフェースにおいてメソッドの実装を提供しない場合、そのメソッドは public で abstract と見なされます。Java 8以降、default メソッドや static メソッドも定義できますが、デフォルトの状態では public かつ abstract です。'
  },
  {
    id: 3,
    category: '継承とポリモーフィズム',
    questionText: '次のコードをコンパイル、実行すると、どのような結果になりますか？',
    codeSnippet: 'public interface A {}\npublic class B implements A {}\npublic class C extends B {}\npublic class Main {\n  public static void main(String[] args) {\n    B b = new B();\n    A a = b;\n    C c = (C) a;\n  }\n}',
    options: [
      '正常に実行される',
      'コンパイルエラーが発生する',
      '実行時に ClassCastException が発生する',
      '実行時に NullPointerException が発生する'
    ],
    correctAnswers: [2],
    isMultipleChoice: false,
    explanation: 'B は A を実装しているため、A 型の変数 a に代入するのは問題ありません。しかし C c = (C) a; のダウンキャストで問題となります。a の実体は B のインスタンスであり、C のインスタンスではありません。コンパイル時には型の関係性があるためエラーになりませんが、実行時に ClassCastException が発生します。'
  },
  {
    id: 4,
    category: 'パッケージとモジュール',
    questionText: 'java.lang パッケージ内のクラスを利用する際、正しいインポート文を選んでください。',
    codeSnippet: null,
    options: [
      'import java.lang.*; を記述しなければならない',
      'インポート文は不要である',
      'include java.lang.*; と記述する',
      'package java.lang; と記述する'
    ],
    correctAnswers: [1],
    isMultipleChoice: false,
    explanation: 'java.lang パッケージはJavaの標準ライブラリであり、全てのクラスが自動的にインポートされます。したがって、java.lang パッケージ内のクラスを使用する際にはインポート文は不要です（記述してもエラーにはなりません）。'
  },
  {
    id: 5,
    category: '演算子と分岐文',
    questionText: '次のコードの実行結果として正しいものを選んでください。',
    codeSnippet: 'public class Main {\n  public static void main(String[] args) {\n    int a = 7 * 4;\n    int b = 30 - 10;\n    if (a > b) System.out.println("X");\n    if (a < b) System.out.println("Y");\n    if (a = b) System.out.println("Z");\n    else System.out.println("W");\n  }\n}',
    options: [
      'X',
      'Y',
      'Z',
      'コンパイルエラー'
    ],
    correctAnswers: [3],
    isMultipleChoice: false,
    explanation: 'if (a = b) の行で代入演算子 = が使用されています。比較演算子 == ではないため、a に b の値を代入しようとしますが、if 文の条件式は boolean 型でなければならないため無効となり、コンパイルエラーが発生します。'
  },
  {
    id: 6,
    category: 'インタフェース',
    questionText: 'インタフェース内で定義される変数の特性について、正しい記述を選んでください。',
    codeSnippet: null,
    options: [
      '自動的に private, static, final である',
      '自動的に public, static, final である',
      '自動的に protected, final である',
      'インスタンス変数として定義できる'
    ],
    correctAnswers: [1],
    isMultipleChoice: false,
    explanation: 'インタフェース内で定義された変数は、自動的に public, static, final です。これはインタフェース内の変数が定数として扱われるためです。private や protected は使えません。'
  },
  {
    id: 7,
    category: '継承とポリモーフィズム',
    questionText: '次のコードをコンパイル、実行すると、どのような結果になりますか？',
    codeSnippet: 'public class MyClass {\n  public static void main(String[] args) {\n    Child ko = new Child();\n    Parent oya = ko;\n    oya.info();\n  }\n}\nclass Parent {\n  public void info(){\n    System.out.println("Parent");\n  }\n}\nclass Child extends Parent {\n  public void info() {\n    System.out.println("Child");\n  }\n}',
    options: [
      'Parent が出力される',
      'Child が出力される',
      'コンパイルエラーになる',
      '実行時例外が発生する'
    ],
    correctAnswers: [1],
    isMultipleChoice: false,
    explanation: 'Childクラスのインスタンス変数koをParent型の変数oyaに代入しています（アップキャスト）。info()メソッドを呼び出すと、変数の型ではなく実体の型（Childクラス）のメソッドが優先されるため（ポリモーフィズム）、「Child」が出力されます。'
  },
  {
    id: 8,
    category: '抽象クラス',
    questionText: '抽象クラス内で抽象メソッドを定義する際に必要なキーワードについて、正しい選択肢を選んでください。',
    codeSnippet: null,
    options: [
      'final',
      'static',
      'abstract',
      'public のみ'
    ],
    correctAnswers: [2],
    isMultipleChoice: false,
    explanation: '抽象クラス内で抽象メソッドを定義するには、abstract キーワードが必要です。抽象メソッドは実装を持たないメソッドであり、その実装はサブクラスで提供されることを示します。final や static は抽象メソッドには適用されません。'
  },
  {
    id: 9,
    category: '配列',
    questionText: '一次元配列の宣言および初期化について正しいものを選びなさい。（2つ選択）',
    codeSnippet: null,
    options: [
      'int numbers = new int[5];',
      'int[] numbers = new int[5];',
      'int[] numbers = new int[];',
      'int[] numbers;',
      'int numbers = new int();'
    ],
    correctAnswers: [1, 3],
    isMultipleChoice: true,
    explanation: '配列を宣言・生成する場合は「int[] numbers = new int[5];」のようにサイズを指定します。また、配列変数の宣言のみであれば「int[] numbers;」が正しい形です。[]の中にサイズを書かなかったり、型に[]を付けないものは不正です。'
  },
  {
    id: 10,
    category: 'ループ文',
    questionText: '以下のコードの /** (1) **/ の部分に挿入するコードとして正しいものはどれですか？',
    codeSnippet: 'public class MyClass {\n  public static void main(String[] args) {\n    int[] nums = {1,2,3,4,5,6,7,8,9,10};\n    for(/** (1) **/) {\n      if(var % 2 == 0)\n        System.out.print(var + " ");\n    }\n  }\n}',
    options: [
      'int var : nums',
      'int var = 0; var < nums.length; var++',
      'var : nums',
      'int nums : var'
    ],
    correctAnswers: [0],
    isMultipleChoice: false,
    explanation: '内部で変数 var を使用していることと「:」を用いる拡張for文であることから、「型 変数名 : コレクションまたは配列」の構文である「int var : nums」が正解です。'
  },
  {
    id: 11,
    category: '演算子と分岐文',
    questionText: '次のコードをコンパイル、実行すると、どのような結果になりますか？',
    codeSnippet: 'public class MyClass {\n  public static void main(String[] args) {\n    int x = 5, y = 6;\n    if(x != 5)\n      System.out.println("x:" + ++x + ",y:" + y--);\n    else if(y-- > ++x)\n      System.out.println("x:" + x++ + ",y:" + --y);\n    else\n      System.out.println("x:" + x + ",y:" + y );\n  }\n}',
    options: [
      'x:5,y:6',
      'x:6,y:6',
      'x:7,y:4',
      'x:6,y:5',
      'コンパイルエラー'
    ],
    correctAnswers: [3],
    isMultipleChoice: false,
    explanation: 'x!=5 は false なので else if に進みます。y-- > ++x では y(6) と x(インクリメントされて6) を比較します。「6 > 6」は false となり else に進みますが、この比較の直後に y はデクリメントされて 5 になります。最終的に else ブロックで x(6) と y(5) が出力されます。'
  },
  {
    id: 12,
    category: 'クラスとオブジェクト',
    questionText: '次のコードにおいて正しいコンストラクタの呼び出し方を選んでください。',
    codeSnippet: 'public class Main {\n  int value;\n\n  public Main(int value) {\n    this.value = value;\n  }\n}',
    options: [
      'Main obj = new Main();',
      'Main obj = new Main(15);',
      'Main obj = new Main("15");',
      'Main obj = new Main(value);'
    ],
    correctAnswers: [1],
    isMultipleChoice: false,
    explanation: 'Mainクラスには引数として int 型を取るコンストラクタが1つ定義されています。そのため、引数に整数を渡す new Main(15); が正しい呼び出し方です。引数なしやString型を渡すとコンパイルエラーになります。'
  },
  {
    id: 13,
    category: 'クラスとオブジェクト',
    questionText: '次のコードを見て、アクセス修飾子が適切に使われているかどうかを判断し、正しい選択肢を選んでください。',
    codeSnippet: 'public class BankAccount {\n  private String accountNumber;\n  private double balance;\n\n  public BankAccount(String accountNumber, double initialBalance) {\n    this.accountNumber = accountNumber;\n    this.balance = initialBalance;\n  }\n\n  public void deposit(double amount) { ... }\n  public void withdraw(double amount) { ... }\n  public double getBalance() { ... }\n\n  private void updateAccountNumber(String newAccountNumber) { ... }\n}',
    options: [
      'すべてのフィールドとメソッドは public にすべきである。',
      'accountNumber と balance は public にし、メソッドは private にすべきである。',
      '適切にカプセル化されており、フィールドは private、公開機能は public となっている。',
      'updateAccountNumber メソッドは public にしなければならない。'
    ],
    correctAnswers: [2],
    isMultipleChoice: false,
    explanation: 'フィールド（変数）は private にして外部からの直接アクセスを防ぎ、必要な操作（depositなど）のみを public メソッドとして公開する設計は、カプセル化の原則に従った正しい設計です。内部処理用の updateAccountNumber が private である点も適切です。'
  },
  {
    id: 14,
    category: '抽象クラス',
    questionText: '次の記述のうち、抽象クラスとそのサブクラスに関する正しいものを選んでください。',
    codeSnippet: null,
    options: [
      '抽象クラス内のすべてのメソッドは abstract でなければならない。',
      '抽象クラスのサブクラスは、必ずすべてのメソッドをオーバーライドしなければならない。',
      '抽象クラスには実装を持つメソッドも定義でき、サブクラスはそれをそのまま使用できる。',
      '抽象クラスは new でインスタンス化することができる。'
    ],
    correctAnswers: [2],
    isMultipleChoice: false,
    explanation: '抽象クラスには実装を持つ通常のメソッドも定義でき、これらのメソッドはサブクラスで再定義せずにそのまま使用できます。抽象クラス内のすべてのメソッドが abstract である必要はありません。'
  },
  {
    id: 15,
    category: 'Javaの基本',
    questionText: 'JREの主な機能は何ですか？',
    codeSnippet: null,
    options: [
      'Javaプログラムを作成し、コンパイルするためのツールを提供する。',
      'Javaアプリケーションを実行するためのソフトウェア環境を提供する。',
      'プログラムのバグを見つけるためのデバッグツールを提供する。',
      'ウェブブラウザ上で動くアプレットを作成する。'
    ],
    correctAnswers: [1],
    isMultipleChoice: false,
    explanation: 'JRE（Java Runtime Environment）は、Javaアプリケーションを実行するために必要な実行環境（JVMや標準クラスライブラリ）を提供するソフトウェアです。コンパイラなどの開発ツールは含まれていません。'
  },
  {
    id: 16,
    category: 'インタフェース',
    questionText: 'インタフェースについての説明として、適切なものはどれですか？（3つ選択）',
    codeSnippet: null,
    options: [
      '複数のクラスで共通の機能を定義するために使うことができる。',
      '直接インスタンス（オブジェクト）を作ることができる。',
      'メソッドの実装を持たず、メソッドのシグネチャだけを定義する。',
      '抽象クラスと異なり、複数のインタフェースを実装することができる。',
      'クラスの実装を完全に定義しなければならない。'
    ],
    correctAnswers: [0, 2, 3],
    isMultipleChoice: true,
    explanation: 'インタフェースは直接インスタンス化できません。また、メソッドの実装を提供するものではなく、シグネチャ（契約）を定義するものです。クラスは複数のインタフェースを同時に実装できます。'
  },
  {
    id: 17,
    category: 'オブジェクト指向',
    questionText: '次の説明のうち、正しいものを選びなさい。（2つ選択）',
    codeSnippet: null,
    options: [
      '継承を使用することで、サブクラスは親クラスのメソッドを再定義（オーバーライド）することができる。',
      'ポリモーフィズムは、親クラスから派生してより具体的なサブクラスを作成することを意味する。',
      '汎化は、クラスのインスタンスを複数作成することである。',
      'ポリモーフィズムは、同じメソッド名で異なるクラスのオブジェクトが異なる動作をすることを指す。',
      '特化は、複数のクラスから共通の親クラスを作成することである。'
    ],
    correctAnswers: [0, 3],
    isMultipleChoice: true,
    explanation: '継承はメソッドのオーバーライドを可能にします。ポリモーフィズムは同じメソッド呼び出しでインスタンスごとに異なる動作を実現することです。汎化は共通の親クラスを作ること、特化はより具体的なサブクラスを作ることを指します。'
  },
  {
    id: 18,
    category: 'クラスとオブジェクト',
    questionText: 'オーバーロードを正しく行うための条件として正しいものを選んでください。',
    codeSnippet: null,
    options: [
      'メソッド名が同じで、戻り値の型が異なればよい。',
      'メソッド名が同じで、引数の型や数が異なればよい。',
      'メソッド名が同じで、アクセス修飾子が異なればよい。',
      'スーパークラスのメソッドと同じシグネチャを持たせればよい。'
    ],
    correctAnswers: [1],
    isMultipleChoice: false,
    explanation: 'オーバーロードの成立条件は「メソッド名が同じ」かつ「引数の型・数・順序が異なる」ことです。戻り値の型やアクセス修飾子が異なるだけではオーバーロードとみなされず、コンパイルエラーになります。'
  },
  {
    id: 19,
    category: 'ループ文',
    questionText: '次のコードをコンパイルし、実行するとどのような結果になりますか？',
    codeSnippet: 'public class Main {\n  public static void main(String[] args) {\n    int num = 5;\n    while (num > 0) {\n      if (num % 2 == 0) {\n        System.out.print(num + " ");\n      } else {\n        System.out.print((num - 1) + " ");\n      }\n      num--;\n    }\n  }\n}',
    options: [
      '4 3 2 1 0',
      '5 4 3 2 1',
      '4 4 2 2 0',
      '無限ループになる'
    ],
    correctAnswers: [2],
    isMultipleChoice: false,
    explanation: 'numが奇数の場合は (num-1) が、偶数の場合は num そのままが出力されます。\nnum=5の時: 4\nnum=4の時: 4\nnum=3の時: 2\nnum=2の時: 2\nnum=1の時: 0\nしたがって 4 4 2 2 0 と出力されます。'
  },
  {
    id: 20,
    category: 'クラスとオブジェクト',
    questionText: '次のコードをコンパイル、実行すると、どのような結果になりますか？',
    codeSnippet: 'public class Main {\n  public static void main(String[] args) {\n    Item i = new Item();\n    i.setName("book");\n    i.printName();\n  }\n}\nclass Item {\n  private String name;\n  public Item(String name) {\n    this.name = name;\n  }\n  public void setName(String name) { this.name = name; }\n  public void printName() { System.out.println(name); }\n}',
    options: [
      'nullが出力される',
      '実行時エラーが発生する',
      'コンパイルエラーになる',
      'bookが出力される'
    ],
    correctAnswers: [2],
    isMultipleChoice: false,
    explanation: 'Itemクラスには String を引数に取るコンストラクタが定義されているため、引数なしのデフォルトコンストラクタは自動生成されません。Mainクラスで new Item() と引数なしでインスタンス化しようとしているため、コンパイルエラーになります。'
  },
  {
    id: 21,
    category: '演算子と分岐文',
    questionText: '次のコードで、result の計算結果を選んでください。',
    codeSnippet: 'public class Main {\n  public static void main(String[] args) {\n    int x = 10;\n    int y = 5;\n    int result = x + y * 2;\n    System.out.println("result = " + result);\n  }\n}',
    options: [
      '20',
      '30',
      '15',
      'コンパイルエラー'
    ],
    correctAnswers: [0],
    isMultipleChoice: false,
    explanation: '演算子の優先順位により、掛け算（*）は足し算（+）よりも優先されます。5 * 2 が計算されて 10 となり、それに 10 を足して 20 になります。'
  },
  {
    id: 22,
    category: '継承とポリモーフィズム',
    questionText: '次の説明のうち、オーバーロードまたはオーバーライドについて正しいものを選びなさい。(2つ選択)',
    codeSnippet: null,
    options: [
      'オーバーロードとは、同じメソッド名で異なる引数の数や型を持つ複数のメソッドを定義することである。',
      'オーバーライドとは、親クラスで定義されたメソッドをサブクラスで再定義することである。',
      'オーバーライドでは、メソッドの戻り値の型を自由に変更することができる。',
      'オーバーロードはアクセス修飾子の違いに基づくものである。'
    ],
    correctAnswers: [0, 1],
    isMultipleChoice: true,
    explanation: 'オーバーライドでは戻り値の型を自由に変更することはできず、親と同じか、そのサブクラス型（共変戻り値）である必要があります。オーバーロードは引数の違いに基づくものです。'
  },
  {
    id: 23,
    category: 'クラスとオブジェクト',
    questionText: '次のうち、メソッドのシグニチャの要素として誤っているものを選びなさい。（3つ選択）',
    codeSnippet: null,
    options: [
      'メソッド名',
      '引数の型と順序',
      '戻り値の型',
      'アクセス修飾子',
      '引数の名前'
    ],
    correctAnswers: [2, 3, 4],
    isMultipleChoice: true,
    explanation: 'メソッドのシグニチャは「メソッド名」と「引数の型と順序」で構成されます。戻り値の型、アクセス修飾子、引数の名前（変数名）はシグニチャには含まれません。'
  },
  {
    id: 24,
    category: '継承とポリモーフィズム',
    questionText: 'コンストラクタ内で super および this キーワードを使用する際のルールについて、正しい選択肢を選んでください。',
    codeSnippet: null,
    options: [
      'super() と this() は同時に使用できる。',
      'コンストラクタ内の任意の行で呼び出すことができる。',
      '必ずコンストラクタの最初の行で呼び出す必要がある。',
      'super() は自クラスの別のコンストラクタを呼び出すために使う。'
    ],
    correctAnswers: [2],
    isMultipleChoice: false,
    explanation: 'コンストラクタ内で super() または this() を使用する場合、それは必ずコンストラクタのブロック内の最初の行で呼び出す必要があります。両方を同時に使用することはできません。'
  },
  {
    id: 25,
    category: 'オブジェクト指向',
    questionText: 'カプセル化によるデータ隠蔽の説明として適切なものはどれですか。',
    codeSnippet: null,
    options: [
      'クラスの継承を禁止すること。',
      '複数のメソッドを同じ名前で定義すること。',
      '変数にクラス外部から直接アクセスできなくなること。',
      'クラスをパッケージにまとめること。'
    ],
    correctAnswers: [2],
    isMultipleChoice: false,
    explanation: 'データ隠蔽（カプセル化）は、フィールド（変数）を private 等にしてクラス外部からの直接アクセスを制御・禁止し、意図しないデータの変更を防ぐ概念です。'
  },
  {
    id: 26,
    category: 'クラスとオブジェクト',
    questionText: '次のうち、private 修飾子を使用できる要素として正しいものを選びなさい。（3つ選択）',
    codeSnippet: null,
    options: [
      'クラスのフィールド',
      'クラスのメソッド',
      'クラスのコンストラクタ',
      'クラスのローカル変数',
      'インタフェースのメソッド'
    ],
    correctAnswers: [0, 1, 2],
    isMultipleChoice: true,
    explanation: 'private修飾子はクラスのメンバ（フィールド、メソッド、コンストラクタ）に指定できます。メソッド内のローカル変数にはアクセス修飾子は付けられません。また、インタフェースのメソッドは暗黙的にpublicとなるためprivateは指定できません。'
  },
  {
    id: 27,
    category: 'クラスとオブジェクト',
    questionText: '次のコードで ❶ の位置でメソッド multiply の正しい呼び出し方を選んでください。',
    codeSnippet: 'public class Main {\n  public static void main(String[] args) {\n    System.out.println(multiply( ❶ ));\n  }\n\n  public static int multiply(int a, int b) {\n    return a * b;\n  }\n}',
    options: [
      'multiply()',
      '4, 5',
      'int 4, int 5',
      '"4", "5"'
    ],
    correctAnswers: [1],
    isMultipleChoice: false,
    explanation: 'メソッドの引数には、宣言された型（int）に合う実際の値（実引数）をカンマ区切りで渡します。したがって「4, 5」と記述して multiply(4, 5) とするのが正しい呼び出し方です。'
  },
  {
    id: 28,
    category: 'Javaの基本',
    questionText: 'JVMの役割は何ですか？',
    codeSnippet: null,
    options: [
      'Javaプログラムのソースコードをコンパイルする。',
      'Javaプログラムを実行するための仮想のコンピュータ（環境）を提供する。',
      'データベースとの接続を管理する。',
      'Webブラウザ上でJavaアプレットを表示する。'
    ],
    correctAnswers: [1],
    isMultipleChoice: false,
    explanation: 'JVM（Java Virtual Machine）は、コンパイルされたバイトコードをOSが理解できる機械語に変換し、プログラムを実行するための仮想マシン環境です。'
  },
  {
    id: 29,
    category: 'ループ文',
    questionText: '次のコードをコンパイルし、実行するとどのような結果になりますか？',
    codeSnippet: 'public class Main {\n  public static void main(String[] args) {\n    for (int i = 1; i <= 3; i++) {\n      for (int j = 1; j <= 3; j++) {\n        System.out.print(i * j + " ");\n      }\n    }\n  }\n}',
    options: [
      '1 2 3 4 5 6 7 8 9',
      '1 2 3 2 4 6 3 6 9',
      '1 4 9',
      'コンパイルエラー'
    ],
    correctAnswers: [1],
    isMultipleChoice: false,
    explanation: 'iが1の時(j=1,2,3) -> 1, 2, 3。 iが2の時(j=1,2,3) -> 2, 4, 6。 iが3の時(j=1,2,3) -> 3, 6, 9 がそれぞれ計算されて出力されます。'
  },
  {
    id: 30,
    category: 'オブジェクト指向',
    questionText: '次の説明のうち、情報隠蔽の概念について正しいものを選んでください。',
    codeSnippet: null,
    options: [
      'クラスの内部実装を隠し、その内部実装に外部からアクセスできないようにすること。',
      'クラスのメソッドをすべて private にすること。',
      'protected フィールドを使って情報を公開すること。',
      'クラスを public にして他のクラスからアクセスできるようにすること。'
    ],
    correctAnswers: [0],
    isMultipleChoice: false,
    explanation: '情報隠蔽とは、クラスの内部構造や処理の詳細を外部から見えなくすることです。すべてのメソッドを private にするわけではなく、必要な機能のみを公開します。'
  },
  {
    id: 31,
    category: 'Javaの基本',
    questionText: '次の文はJavaのクラスファイルに関する説明です。正しいものをすべて選んでください。（2つ選択）',
    codeSnippet: null,
    options: [
      'クラスファイルは拡張子が .java である。',
      'クラスファイルはJVM上で実行可能なバイトコードを含む。',
      'クラスファイルはソースコードと全く同じ構造である。',
      'コンパイルされたクラスファイルは特定のOSに依存しない。',
      'クラスファイルは他のプログラミング言語で直接実行できる。'
    ],
    correctAnswers: [1, 3],
    isMultipleChoice: true,
    explanation: 'Javaのソースコード（.java）をコンパイルすると生成されるのがクラスファイル（.class）です。これにはバイトコードが含まれており、JVMが搭載されていればOSに依存せずに実行できる（Write once, run anywhere）のが特徴です。'
  },
  {
    id: 32,
    category: '変数とデータ型',
    questionText: '次のコードをコンパイル、実行すると、どのような結果になりますか？',
    codeSnippet: 'public class MyClass {\n  public static void main(String[] args) {\n    long a, b, c;\n    a = 100;\n    b = 100000L;\n    System.out.println("a:" + a + ",b:" + b + ",c:" + c);\n  }\n}',
    options: [
      '正常に実行され、a, b, c の値が表示される',
      'c が初期化されていないためコンパイルエラーになる',
      'c に 0 が代入されて表示される',
      '実行時に NullPointerException が発生する'
    ],
    correctAnswers: [1],
    isMultipleChoice: false,
    explanation: 'ローカル変数は使用する前に必ず明示的に初期化する必要があります。変数 c は宣言されただけで値が代入されていないため、出力処理でアクセスしようとするとコンパイルエラーになります。'
  },
  {
    id: 33,
    category: 'パッケージとモジュール',
    questionText: 'sample パッケージで宣言されたクラスで com.oracle.api パッケージの MyUtilities クラスをインポートするにはどの import 文を使用すればよいですか。(2つ選択)',
    codeSnippet: null,
    options: [
      'import com.oracle.api;',
      'import com.oracle.api.MyUtilities;',
      'import com.oracle.*;',
      'import com.oracle.api.*;',
      'include com.oracle.api.MyUtilities;'
    ],
    correctAnswers: [1, 3],
    isMultipleChoice: true,
    explanation: 'クラスを単一でインポートする場合は「import com.oracle.api.MyUtilities;」のように完全修飾名を指定します。パッケージ内のすべてのクラスを対象にする場合はワイルドカードを使用して「import com.oracle.api.*;」と記述します。'
  },
  {
    id: 34,
    category: 'Javaの基本',
    questionText: 'JDKには何が含まれていますか？',
    codeSnippet: null,
    options: [
      'JREのみが含まれている。',
      'コンパイラのみが含まれている。',
      'JREと、コンパイラなどの開発ツールが含まれている。',
      'オペレーティングシステムが含まれている。'
    ],
    correctAnswers: [2],
    isMultipleChoice: false,
    explanation: 'JDK（Java Development Kit）はJavaプログラムを作成するためのセットであり、実行環境であるJREに加えて、コンパイラ（javac）などの開発ツールが含まれています。'
  },
  {
    id: 35,
    category: '変数とデータ型',
    questionText: '次のうち、Javaの基本データ型（プリミティブ型）に含まれないものはどれですか？',
    codeSnippet: null,
    options: [
      'int',
      'boolean',
      'double',
      'String'
    ],
    correctAnswers: [3],
    isMultipleChoice: false,
    explanation: 'Javaの基本データ型は byte, short, int, long, float, double, char, boolean の8種類です。String は文字列を扱うためのクラスであり、参照型です。'
  },
  {
    id: 36,
    category: '継承とポリモーフィズム',
    questionText: 'superキーワードについて正しいものを以下の選択肢から選んでください。（2つ選択）',
    codeSnippet: null,
    options: [
      'スーパークラスのコンストラクタを呼び出すために使用する。',
      'スーパークラスの private メソッドにアクセスできる。',
      'スーパークラスのメソッドやフィールドにアクセスするために使用する。',
      'サブクラスのコンストラクタを呼び出すために使用する。'
    ],
    correctAnswers: [0, 2],
    isMultipleChoice: true,
    explanation: 'super キーワードは、スーパークラスのコンストラクタを呼び出したり（super()）、スーパークラスのフィールドやメソッドにアクセスしたり（super.メンバ名）するために使用します。private メンバにはアクセスできません。'
  },
  {
    id: 37,
    category: 'クラスとオブジェクト',
    questionText: '次のコードを確認し、正しい説明を選んでください。',
    codeSnippet: 'public class Main {\n  public static void main(String[] args) {\n    System.out.println(add(5, 3));\n    System.out.println(add(2.5, 3.5));\n  }\n\n  public static int add(int a, int b) {\n    return a + b;\n  }\n\n  public static double add(double a, double b) {\n    return a + b;\n  }\n}',
    options: [
      '戻り値の型が異なるため、コンパイルエラーになる。',
      '引数の型が異なるため、正しくオーバーロードされている。',
      '同じメソッド名を使用することはできない。',
      '実行時にエラーが発生する。'
    ],
    correctAnswers: [1],
    isMultipleChoice: false,
    explanation: 'メソッド名が同じでも、引数の型や数が異なればオーバーロードとして正しくコンパイルされます。このコードでは int 型を取る add と double 型を取る add が正しくオーバーロードされています。'
  },
  {
    id: 38,
    category: '演算子と分岐文',
    questionText: '次のプログラムの処理結果について、正しいものを選んでください。',
    codeSnippet: 'public class Main {\n  public static void main(String[] args) {\n    int x = 25;\n    int y = 25;\n    boolean result = (x == y);\n    System.out.println(result);\n  }\n}',
    options: [
      'true',
      'false',
      'コンパイルエラー',
      '実行時エラー'
    ],
    correctAnswers: [0],
    isMultipleChoice: false,
    explanation: 'プリミティブ型の比較において == 演算子は値が等しいかを判定します。x と y はどちらも 25 なので条件を満たし、result には true が代入されて出力されます。'
  },
  {
    id: 39,
    category: 'クラスとオブジェクト',
    questionText: 'メソッドのオーバーロードを正しく行っているクラスの宣言はどれですか？',
    codeSnippet: null,
    options: [
      'class MyClass { public void methodX(int m, int n) {} public void methodX(int o) {} }',
      'class MyClass { public void methodX(int m, int n) {} public int methodX(int m, int n) { return m + n; } }',
      'class MyClass { public void methodX(int m, int n) {} public void methodY() {} }',
      'class MyClass { public void methodX(int m, int n) {} public void methodX(int a, int b) {} }'
    ],
    correctAnswers: [0],
    isMultipleChoice: false,
    explanation: 'オーバーロードの条件は「メソッド名が同じで、引数の型・数・順序が異なる」ことです。選択肢1は引数の数が異なっているため正しいオーバーロードです。戻り値のみの変更や変数名のみの違いはコンパイルエラーになります。'
  },
  {
    id: 40,
    category: 'Javaの基本',
    questionText: '次のシナリオに最も適したJavaエディションを選びなさい。\n「銀行の内部システムで利用される大規模なトランザクション処理システム。複雑なビジネスロジックを処理し、大量のデータを効率的に管理する必要がある。ユーザーにGUIが提供される。」',
    codeSnippet: null,
    options: [
      'Java ME',
      'Java SE のみ',
      'Java EE のみ',
      'Java SE (GUI) と Java EE (ビジネスロジック) の組み合わせ'
    ],
    correctAnswers: [3],
    isMultipleChoice: false,
    explanation: 'Java SEで基本機能やGUIを作成し、Java EE（Jakarta EE）で大規模なトランザクション処理や複雑なビジネスロジックを管理するという組み合わせが最も適しています。'
  },
  {
    id: 41,
    category: '演算子と分岐文',
    questionText: '次のコードをコンパイル、実行すると、どのような結果になりますか？',
    codeSnippet: 'public class MyClass {\n  public static void main(String[] args) {\n    String str = "x";\n    switch(str) {\n      case "w": System.out.print("w");\n      case "x": System.out.print("x");\n      case "y": System.out.print("y");\n      break;\n      case "z": System.out.print("z");\n      default: System.out.print(".");\n    }\n  }\n}',
    options: [
      'x',
      'xy',
      'x.',
      'xyz.'
    ],
    correctAnswers: [1],
    isMultipleChoice: false,
    explanation: 'str は "x" なので case "x": に合致し、"x" が出力されます。しかし break 文がないためフォールスルーが発生し、次の case "y": の処理も実行され "y" が出力されます。そこで break があるため switch を抜けます。結果として "xy" が出力されます。'
  },
  {
    id: 42,
    category: '演算子と分岐文',
    questionText: '次のコードをコンパイル、実行すると、どのような結果になりますか？',
    codeSnippet: 'public class Main {\n  public static void main(String[] args) {\n    int a = 7;\n    if (a > 5)\n      System.out.println("a is greater than 5");\n    System.out.println("This is another line");\n  }\n}',
    options: [
      'a is greater than 5 と This is another line が表示される',
      'a is greater than 5 のみ表示される',
      'This is another line のみ表示される',
      'コンパイルエラー'
    ],
    correctAnswers: [0],
    isMultipleChoice: false,
    explanation: 'if文に中括弧 {} がない場合、条件によって実行されるのは直後の1行のみです。条件 a > 5 は true なので1行目が出力され、2行目の "This is another line" は if 文の制御外であるため常に実行・出力されます。'
  },
  {
    id: 43,
    category: 'クラスとオブジェクト',
    questionText: '次のクラス Customer におけるコンストラクタの動作について正しい選択肢を選んでください。',
    codeSnippet: 'public class Customer {\n  private String name;\n  private int id;\n\n  // コンストラクタが定義されていない場合\n}',
    options: [
      'インスタンスを生成するためには明示的にコンストラクタを記述しなければならない。',
      'コンパイルエラーになる。',
      'コンパイラが引数なしのデフォルトコンストラクタを自動生成する。',
      'デフォルトコンストラクタはフィールドをランダムな値で初期化する。'
    ],
    correctAnswers: [2],
    isMultipleChoice: false,
    explanation: 'クラスにコンストラクタが一つも明示的に定義されていない場合、Javaコンパイラは引数なし・処理なしの「デフォルトコンストラクタ」を自動的に付与します。'
  },
  {
    id: 44,
    category: '変数とデータ型',
    questionText: '次のコードをコンパイル、実行コマンド `java CommandLineSum 7 14 21` で実行すると、どのような結果になりますか？',
    codeSnippet: 'public class CommandLineSum {\n  public static void main(String[] args) {\n    int sum = 0;\n    for (int i =0; i < args.length; i++) {\n      sum += args[i];\n    }\n    System.out.println("合計: " + sum);\n  }\n}',
    options: [
      '合計: 42 が出力される',
      '合計: 71421 が出力される',
      'コンパイルエラーになる',
      '実行時に例外が発生する'
    ],
    correctAnswers: [2],
    isMultipleChoice: false,
    explanation: 'コマンドライン引数 args は String 配列です。String 型の要素を int 型の sum にそのまま加算（+=）しようとしているため、型の不一致によりコンパイルエラーが発生します。'
  },
  {
    id: 45,
    category: '変数とデータ型',
    questionText: '次のコードがコンパイルエラーにならないように ❶ の部分に当てはまるキーワードをいれてください。',
    codeSnippet: 'public class Main {\n  public static void main(String[] args) {\n    double b = 5.5;\n    int a = ( ❶ ) b;\n    System.out.println(a);\n  }\n}',
    options: [
      'double',
      'int',
      'float',
      'String'
    ],
    correctAnswers: [1],
    isMultipleChoice: false,
    explanation: '大きなデータ型（double）から小さなデータ型（int）へ変換するには、明示的なキャストが必要です。代入先の型に合わせて (int) とキャストすることでコンパイルエラーを防ぐことができます。'
  },
  {
    id: 46,
    category: 'Javaの基本',
    questionText: 'Javaはどのような特徴を持っていますか？',
    codeSnippet: null,
    options: [
      '特定のOSでしか動作しない。',
      '手続き型プログラミング言語である。',
      'プラットフォーム非依存であり、オブジェクト指向である。',
      'メモリ管理を手動で行う必要がある。'
    ],
    correctAnswers: [2],
    isMultipleChoice: false,
    explanation: 'JavaはJVMを介すことで「プラットフォーム非依存」を実現し、プログラムを部品（オブジェクト）として組み立てる「オブジェクト指向」の言語です。メモリ管理はガベージコレクションによって自動化されています。'
  },
  {
    id: 47,
    category: '演算子と分岐文',
    questionText: '次のコードがあります。このコードに適切な演算子を選んで、zに15が代入される正しい出力を得るようにしてください。',
    codeSnippet: 'public class Main {\n  public static void main(String[] args) {\n    int x = 10;\n    int y = 5;\n    int z = x;\n\n    // z の値に y の値を加算して z に代入する\n    z ❶ y;\n    System.out.println("z = " + z);\n  }\n}',
    options: [
      '+',
      '=+',
      '+=',
      '++'
    ],
    correctAnswers: [2],
    isMultipleChoice: false,
    explanation: '変数 z 自身に y の値を加算して再代入する複合代入演算子は += です。「z += y;」は「z = z + y;」と同義になります。'
  },
  {
    id: 48,
    category: 'インタフェース',
    questionText: '次のコードをコンパイル、実行すると、どのような結果になりますか？',
    codeSnippet: 'public class HelloImpl extends AbstractHello {\n  public static void main(String[] args) {\n    Hello hello = new HelloImpl();\n    hello.greeting();\n  }\n}\ninterface Hello {\n  void greeting();\n}\nabstract class AbstractHello implements Hello {\n  public void greeting() {\n    System.out.println("Hello World");\n  }\n}',
    options: [
      'コンパイルエラーになる',
      '実行時に例外が発生する',
      '何も出力されない',
      'Hello World が出力される'
    ],
    correctAnswers: [3],
    isMultipleChoice: false,
    explanation: 'HelloImpl は AbstractHello を継承しています。AbstractHello では Hello インタフェースの greeting() メソッドが実装されています。したがって、HelloImpl のインスタンスから greeting() を呼ぶと、親クラスのメソッドが実行され "Hello World" が出力されます。'
  },
  {
    id: 49,
    category: '継承とポリモーフィズム',
    questionText: '次のコードを完成させ、Dog クラスが Animal クラスを正しく継承していることを確認してください。',
    codeSnippet: 'public class Animal {\n  void makeSound() {\n    System.out.println("Animal makes a sound");\n  }\n}\n\npublic class Dog ❶ Animal {\n  @Override\n  void makeSound() {\n    System.out.println("Dog barks");\n  }\n}',
    options: [
      'implements',
      'extends',
      'inherits',
      'uses'
    ],
    correctAnswers: [1],
    isMultipleChoice: false,
    explanation: 'Javaで他のクラスを継承する際に使用するキーワードは extends です。implements はインタフェースの実装に使用します。'
  },
  {
    id: 50,
    category: '継承とポリモーフィズム',
    questionText: '次の選択肢の中から、オーバーライドに関する正しい説明を選んでください。',
    codeSnippet: null,
    options: [
      'サブクラスがスーパークラスのメソッドを削除すること。',
      'サブクラスがスーパークラスのメソッドを再定義し、新しい動作を持たせること。',
      '同じクラス内に同名のメソッドを複数定義すること。',
      'スーパークラスのメソッドをそのまま呼び出すこと。'
    ],
    correctAnswers: [1],
    isMultipleChoice: false,
    explanation: 'オーバーライドとは、スーパークラスで定義されているメソッドを、サブクラスで独自の内容に再定義（上書き）して新しい動作を持たせることです。'
  },
  {
    id: 51,
    category: '抽象クラス',
    questionText: '抽象クラスについての説明として、適切なものはどれですか？（3つ選択）',
    codeSnippet: null,
    options: [
      '抽象クラスは直接インスタンス（オブジェクト）を作ることができない。',
      '抽象クラスには必ず抽象メソッドが含まれていなければならない。',
      '抽象クラスは他のクラスから継承することができる。',
      '抽象クラスは完全な実装を提供しなければならない。',
      '抽象クラスは部分的な実装を提供できる。'
    ],
    correctAnswers: [0, 2, 4],
    isMultipleChoice: true,
    explanation: '抽象クラスは直接 new でインスタンス化できません。また、一部のメソッドに実装を持たせつつ（部分的な実装）、他のメソッドを抽象メソッドとしてサブクラスに実装を強制することができます。抽象メソッドが一つも含まれていなくても abstract クラスとして定義可能です。'
  },
  {
    id: 52,
    category: '継承とポリモーフィズム',
    questionText: '次のコードをコンパイル、実行すると、どのような結果になりますか？',
    codeSnippet: 'public class Animal {\n  public void makeSound() {\n    System.out.println("Animal sound");\n  }\n}\n\npublic class Dog extends Animal {\n  public void makeSound() {\n    System.out.println("Bark");\n  }\n}\n\npublic class Main {\n  public static void main(String[] args) {\n    Animal myAnimal = new Dog();\n    myAnimal.makeSound();\n  }\n}',
    options: [
      'Animal sound',
      'Bark',
      'コンパイルエラー',
      '実行時例外'
    ],
    correctAnswers: [1],
    isMultipleChoice: false,
    explanation: 'Animal型の変数 myAnimal に Dog のインスタンスを代入しています。メソッド呼び出し時は、変数の型ではなく「実際のインスタンスの型（Dog）」でオーバーライドされたメソッドが優先して実行されるため、"Bark" が出力されます（ポリモーフィズム）。'
  },
  {
    id: 53,
    category: '継承とポリモーフィズム',
    questionText: '次のコードをコンパイル、実行すると、どのような結果になりますか？',
    codeSnippet: 'public class MyClass {\n  public static void main(String[] args) {\n    Sub test = new Sub();\n    test.display("Duke");\n  }\n}\nclass Base {\n  public void display(String msg) {\n    System.out.println("Hello," + msg);\n  }\n}\nclass Sub extends Base {\n  public void display() {\n    super.display("Java");\n  }\n}',
    options: [
      'Hello, Java',
      'Hello, Duke',
      'コンパイルエラー',
      '実行時例外'
    ],
    correctAnswers: [1],
    isMultipleChoice: false,
    explanation: 'Subクラスの display() と Baseクラスの display(String msg) は引数が異なるため「オーバーロード」の関係になります。mainメソッドから test.display("Duke") と引数付きで呼んでいるため、継承元の Baseクラスのメソッドが直接実行され "Hello, Duke" が出力されます。'
  },
  {
    id: 54,
    category: 'クラスとオブジェクト',
    questionText: 'this キーワードを使って自クラスのメソッドやインスタンス変数にアクセスする方法として正しいものを選んでください。',
    codeSnippet: null,
    options: [
      'super.変数名',
      'this.変数名 または this.メソッド名()',
      'class.変数名',
      'self.変数名'
    ],
    correctAnswers: [1],
    isMultipleChoice: false,
    explanation: 'this は実行中の自身のインスタンスを指すキーワードです。自身のフィールドやメソッドにアクセスする際は `this.変数名` または `this.メソッド名()` と記述します。'
  },
  {
    id: 55,
    category: 'パッケージとモジュール',
    questionText: '次のコード例では、Person クラスが com.example パッケージに所属するように設定します。空欄に適切なキーワードを記入して、クラスが正しいパッケージに宣言されるようにしてください。',
    codeSnippet: ' ❶ com.example;\n\npublic class Person {\n\n}',
    options: [
      'import',
      'include',
      'package',
      'using'
    ],
    correctAnswers: [2],
    isMultipleChoice: false,
    explanation: 'クラスを特定のパッケージに所属させるためには、ソースファイルの先頭に package キーワードを使用して宣言します。'
  },
  {
    id: 56,
    category: 'ループ文',
    questionText: '次のコードをコンパイル、実行すると、どのような結果になりますか？',
    codeSnippet: 'public class MyClass {\n  public static void main(String[] args) {\n    int i = 0;\n    do {\n      System.out.print("hi ");\n    } while(i++ < 1);\n  }\n}',
    options: [
      'hi が1回出力される',
      'hi hi が出力される',
      'hi hi hi が出力される',
      '無限ループになる'
    ],
    correctAnswers: [1],
    isMultipleChoice: false,
    explanation: 'do-while文なのでまず無条件に1回目 "hi " が出力されます。その後 while(i++ < 1) が評価されます。i(0) < 1 は true なのでループ継続となり、この評価直後に i は 1 にインクリメントされます。2回目の "hi " を出力後、while(1 < 1) が評価され false となるためループ終了です。結果として "hi " が2回出力されます。'
  },
  {
    id: 57,
    category: '継承とポリモーフィズム',
    questionText: 'ポリモフィズムと関係が深いものはどれですか。(2つ選択)',
    codeSnippet: null,
    options: [
      '変数のカプセル化',
      'クラスの継承',
      'インタフェースの実装',
      'パッケージのインポート',
      '例外処理'
    ],
    correctAnswers: [1, 2],
    isMultipleChoice: true,
    explanation: 'ポリモーフィズム（多態性）は、同じメソッド呼び出しに対してインスタンスごとに異なる振る舞いを行わせる仕組みです。これは主に「クラスの継承によるメソッドのオーバーライド」と「インタフェースの実装」によって実現されます。'
  },
  {
    id: 58,
    category: '配列',
    questionText: '次のコードをコンパイル、実行すると、どのような結果になりますか？',
    codeSnippet: 'public class Copy {\n  public static void main(String[] args) {\n    char[] cArr1 = new char[7];\n    cArr1[0] = \'J\';\n    cArr1[1] = \'a\';\n    cArr1[2] = \'v\';\n    cArr1[3] = \'a\';\n    char[] cArr2 = {\'T\',\'e\',\'a\'};\n    cArr1 = cArr2;\n    System.out.println(cArr1);\n  }\n}',
    options: [
      'Java',
      'JavaTea',
      'Tea',
      'コンパイルエラー'
    ],
    correctAnswers: [2],
    isMultipleChoice: false,
    explanation: '配列変数は参照型です。「cArr1 = cArr2;」の代入により、cArr1 は cArr2 が指し示す配列オブジェクト（"Tea"が格納された要素数3の配列）を参照するようになります。したがって出力は "Tea" になります。'
  },
  {
    id: 59,
    category: 'オブジェクト指向',
    questionText: '関係するデータとそのデータを使う処理をまとめることを何というか。正しいものを選んでください。',
    codeSnippet: null,
    options: [
      '抽象化',
      '情報隠蔽',
      'カプセル化',
      'データ隠蔽'
    ],
    correctAnswers: [2],
    isMultipleChoice: false,
    explanation: 'データ（フィールド/属性）とそのデータを操作する処理（メソッド/振る舞い）を一つのまとまり（クラス等）にまとめることを「カプセル化（またはクラス化）」と呼びます。'
  },
  {
    id: 60,
    category: 'Javaの基本',
    questionText: '以下のコードが DisplayTest.java というファイル名で保存されています。このコードについて正しい説明はどれですか？',
    codeSnippet: 'class Test1 {\n  public void display() {\n    System.out.println("HelloWorld !");\n  }\n}\npublic class Test2 {\n  public void display() {\n    System.out.println("HelloJava !");\n  }\n}\nclass DisplayTest {\n  public static void main(String[] args) {\n    Test1 obj = new Test1();\n    obj.display();\n  }\n}',
    options: [
      '正常にコンパイルされ、HelloWorld ! が出力される。',
      'ソースファイル名と public クラスの名前が一致していないため、コンパイルエラーになる。',
      '実行時にクラスが見つからずエラーになる。',
      'クラスファイルは1つだけ生成される。'
    ],
    correctAnswers: [1],
    isMultipleChoice: false,
    explanation: 'Javaではソースファイル内に public クラスを定義する場合、ソースファイル名とその public クラスの名前が完全に一致している必要があります。このコードでは public クラス Test2 があるのにファイル名が DisplayTest.java となっているため、コンパイルエラーになります。'
  }
];

const CATEGORIES = [...new Set(QUESTIONS.map(q => q.category))];


// ==========================================
// 3. Main Application Component
// ==========================================
export default function App() {
  // Authentication state
  const [user, setUser] = useState(null);
  const [authChecking, setAuthChecking] = useState(true);

  // Application state
  const [mode, setMode] = useState('home'); // 'home', 'category', 'quiz', 'result'
  const [quizType, setQuizType] = useState('overall'); // 'overall', 'category', 'review'
  const [currentQuestions, setCurrentQuestions] = useState([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [userAnswers, setUserAnswers] = useState({}); // { questionId: [selectedOptions] }
  const [wrongAnswerIds, setWrongAnswerIds] = useState([]);
  const [toastMessage, setToastMessage] = useState(null);
  const [timeLeft, setTimeLeft] = useState(null); // Timer state (in seconds)
  const [showExplanation, setShowExplanation] = useState(false); // For immediate feedback

  // AI Chat state
  const [isChatOpen, setIsChatOpen] = useState(false);
  const [chatHistory, setChatHistory] = useState([
    { role: 'model', parts: [{ text: 'こんにちは！Java Bronzeの学習アシスタントです。問題の解説で分からないことや、Javaに関する質問があれば何でも聞いてくださいね。' }] }
  ]);
  const [chatInput, setChatInput] = useState('');
  const [isChatLoading, setIsChatLoading] = useState(false);
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [hasApiKey, setHasApiKey] = useState(() => { try { return !!localStorage.getItem(LS_API_KEY); } catch (e) { return false; } });
  const [showKeyForm, setShowKeyForm] = useState(false);
  const chatEndRef = useRef(null);

  // ------------------------------------------
  // Firebase Setup Hooks
  // ------------------------------------------
  useEffect(() => {
    const initAuth = async () => {
      if (!auth) return setAuthChecking(false);
      try {
        if (typeof __initial_auth_token !== 'undefined' && __initial_auth_token) {
          await signInWithCustomToken(auth, __initial_auth_token);
        } else {
          await signInAnonymously(auth);
        }
      } catch (error) {
        console.error("Auth initialization error", error);
      }
    };
    initAuth();

    if (auth) {
      const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
        setUser(currentUser);
        setAuthChecking(false);
      });
      return () => unsubscribe();
    } else {
      setAuthChecking(false);
    }
  }, []);

  useEffect(() => {
    if (!user || !db) {
      // Firebase未設定時はローカル保存から読み込む
      setWrongAnswerIds(loadWrongIds());
      return;
    }

    // Listen to wrong answers subcollection
    const wrongAnswersRef = collection(db, 'artifacts', appId, 'users', user.uid, 'wrongAnswers');
    const unsubscribe = onSnapshot(wrongAnswersRef, (snapshot) => {
      const ids = snapshot.docs.map(doc => parseInt(doc.id, 10));
      setWrongAnswerIds(ids);
    }, (error) => {
      console.error("Firestore onSnapshot error:", error);
    });

    return () => unsubscribe();
  }, [user]);

  // ------------------------------------------
  // Timer Hook
  // ------------------------------------------
  useEffect(() => {
    let timerId;
    if (mode === 'quiz' && timeLeft !== null && timeLeft > 0) {
      timerId = setInterval(() => {
        setTimeLeft(prev => prev - 1);
      }, 1000);
    } else if (mode === 'quiz' && timeLeft === 0) {
      showToast('時間切れです！テストを強制終了します。');
      handleSubmit();
      setTimeLeft(null);
    }
    return () => clearInterval(timerId);
  }, [mode, timeLeft]);

  // AI Chat Auto-scroll
  useEffect(() => {
    if (isChatOpen) {
      chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [chatHistory, isChatOpen, isChatLoading]);

  // ------------------------------------------
  // Helper Functions
  // ------------------------------------------
  const showToast = (message) => {
    setToastMessage(message);
    setTimeout(() => setToastMessage(null), 3000);
  };

  const checkCorrect = (correctAnswers, userAns = []) => {
    if (correctAnswers.length !== userAns.length) return false;
    const sortedCorrect = [...correctAnswers].sort();
    const sortedUser = [...userAns].sort();
    return sortedCorrect.every((val, index) => val === sortedUser[index]);
  };

  const formatTime = (seconds) => {
    if (seconds === null) return '';
    const m = Math.floor(seconds / 60).toString().padStart(2, '0');
    const s = (seconds % 60).toString().padStart(2, '0');
    return `${m}:${s}`;
  };

  // ------------------------------------------
  // Actions
  // ------------------------------------------
  const startOverallTest = () => {
    // 実際の模試形式：60問をランダム抽出、65分（3900秒）
    const shuffled = [...QUESTIONS].sort(() => 0.5 - Math.random()).slice(0, 60);
    setCurrentQuestions(shuffled);
    setUserAnswers({});
    setCurrentIndex(0);
    setQuizType('overall');
    setTimeLeft(65 * 60);
    setShowExplanation(false);
    setMode('quiz');
  };

  const startCategoryTest = (category) => {
    const filtered = QUESTIONS.filter(q => q.category === category);
    setCurrentQuestions(filtered);
    setUserAnswers({});
    setCurrentIndex(0);
    setQuizType('category');
    setTimeLeft(null); // タイマーなし
    setShowExplanation(false);
    setMode('quiz');
  };

  const startReviewTest = () => {
    if (wrongAnswerIds.length === 0) {
      showToast('素晴らしい！現在間違えた問題は記録されていません。');
      return;
    }
    const reviewQuestions = QUESTIONS.filter(q => wrongAnswerIds.includes(q.id));
    setCurrentQuestions(reviewQuestions);
    setUserAnswers({});
    setCurrentIndex(0);
    setQuizType('review');
    setTimeLeft(null); // タイマーなし
    setShowExplanation(false);
    setMode('quiz');
  };

  const handleOptionToggle = (questionId, optionIndex, isMultipleChoice) => {
    if (showExplanation) return; // 解説表示中は変更不可
    setUserAnswers(prev => {
      const currentSelection = prev[questionId] || [];
      if (isMultipleChoice) {
        if (currentSelection.includes(optionIndex)) {
          return { ...prev, [questionId]: currentSelection.filter(i => i !== optionIndex) };
        } else {
          return { ...prev, [questionId]: [...currentSelection, optionIndex].sort() };
        }
      } else {
        return { ...prev, [questionId]: [optionIndex] };
      }
    });
  };

  const handleCheckAnswer = async () => {
    const currentQ = currentQuestions[currentIndex];
    const uAns = userAnswers[currentQ.id] || [];
    if (uAns.length === 0) return;

    setShowExplanation(true);

    // 分野別学習モードのときは、その場で結果を保存（Firebase、なければローカル）
    if (!(user && db)) {
      const isCorrectLocal = checkCorrect(currentQ.correctAnswers, uAns);
      setWrongAnswerIds(prev => {
        const next = !isCorrectLocal
          ? Array.from(new Set([...prev, currentQ.id]))
          : prev.filter(id => id !== currentQ.id);
        saveWrongIds(next);
        return next;
      });
    }
    if (user && db) {
      const isCorrect = checkCorrect(currentQ.correctAnswers, uAns);
      const docRef = doc(db, 'artifacts', appId, 'users', user.uid, 'wrongAnswers', String(currentQ.id));
      
      try {
        if (!isCorrect) {
          await setDoc(docRef, { lastAttempted: Date.now() });
        } else if (wrongAnswerIds.includes(currentQ.id)) {
          await deleteDoc(docRef);
        }
      } catch (error) {
        console.error("Error updating Firestore:", error);
      }
    }
  };

  const handleNext = () => {
    setShowExplanation(false);
    if (currentIndex < currentQuestions.length - 1) {
      setCurrentIndex(currentIndex + 1);
    }
  };

  const handlePrev = () => {
    if (currentIndex > 0) {
      setCurrentIndex(currentIndex - 1);
    }
  };

  const handleSubmit = async () => {
    // 総合・復習モードの場合のみ、最後にまとめて保存（分野別は1問ずつ更新済み）
    if (quizType !== 'category' && !(user && db)) {
      setWrongAnswerIds(prev => {
        let next = [...prev];
        for (const q of currentQuestions) {
          const a = userAnswers[q.id] || [];
          const ok = checkCorrect(q.correctAnswers, a);
          if (!ok) { if (!next.includes(q.id)) next.push(q.id); }
          else { next = next.filter(id => id !== q.id); }
        }
        saveWrongIds(next);
        return next;
      });
    }
    if (quizType !== 'category' && user && db) {
      for (const q of currentQuestions) {
        const uAns = userAnswers[q.id] || [];
        const isCorrect = checkCorrect(q.correctAnswers, uAns);
        const docRef = doc(db, 'artifacts', appId, 'users', user.uid, 'wrongAnswers', String(q.id));
        
        try {
          if (!isCorrect) {
            await setDoc(docRef, { lastAttempted: Date.now() });
          } else if (wrongAnswerIds.includes(q.id)) {
            await deleteDoc(docRef);
          }
        } catch (error) {
          console.error("Error updating Firestore:", error);
        }
      }
    }
    setMode('result');
  };

  const returnHome = () => {
    setMode('home');
    setCurrentQuestions([]);
    setUserAnswers({});
    setTimeLeft(null);
    setShowExplanation(false);
  };

  // ------------------------------------------
  // AI Chat Function
  // ------------------------------------------
  const handleSendMessage = async () => {
    if (!chatInput.trim() || isChatLoading) return;
    const userMessage = chatInput.trim();
    setChatInput('');
    
    const newUserMessage = { role: 'user', parts: [{ text: userMessage }] };
    const updatedHistory = [...chatHistory, newUserMessage];
    setChatHistory(updatedHistory);
    setIsChatLoading(true);

    try {
      // 現在開いている問題があれば、その情報をシステムプロンプトに動的に付与する
      let context = '現在、特定の問題は開いていません。一般的なJavaの質問として回答してください。';
      if (mode === 'quiz' && currentQuestions.length > 0) {
        const currentQ = currentQuestions[currentIndex];
        const correctAnswerTexts = currentQ.correctAnswers.map(idx => currentQ.options[idx]).join(', ');
        context = `
ユーザーは現在以下の問題に取り組んでいます。この問題に関連する質問の可能性が高いです。
【問題カテゴリ】: ${currentQ.category}
【問題文】: ${currentQ.questionText}
【コードスニペット】:
${currentQ.codeSnippet || 'なし'}
【選択肢】: ${currentQ.options.join(' / ')}
【正解】: ${correctAnswerTexts}
【解説】: ${currentQ.explanation}
`;
      }

      const systemPrompt = `あなたはJava Bronze試験対策の専門インストラクターAIです。
初心者にも優しく、わかりやすく、正確にJavaの仕様を解説してください。
常に丁寧な言葉遣いを心がけてください。

【現在の状況】
${context}
`;

      const payload = {
        contents: updatedHistory,
        systemInstruction: { parts: [{ text: systemPrompt }] },
      };

      const apiKey = (() => { try { return localStorage.getItem(LS_API_KEY) || ''; } catch (e) { return ''; } })();
      if (!apiKey) {
        setChatHistory(prev => [...prev, { role: 'model', parts: [{ text: 'AIチューターを使うには、Gemini APIキーの設定が必要です。チャット上部の「APIキー設定」から、ご自身のAPIキーを入力してください（キーはこのブラウザ内にのみ保存され、外部に送信されることはありません）。' }] }]);
        setIsChatLoading(false);
        return;
      }
      const apiUrl = `https://generativelanguage.googleapis.com/v1beta/models/gemini-3-flash-preview:generateContent?key=${apiKey}`;

      const response = await fetch(apiUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      const result = await response.json();
      const text = result.candidates?.[0]?.content?.parts?.[0]?.text;

      if (text) {
        setChatHistory(prev => [...prev, { role: 'model', parts: [{ text }] }]);
      } else {
        setChatHistory(prev => [...prev, { role: 'model', parts: [{ text: "申し訳ありません。回答の生成に失敗しました。" }] }]);
      }
    } catch (error) {
      console.error(error);
      setChatHistory(prev => [...prev, { role: 'model', parts: [{ text: "通信エラーが発生しました。しばらく経ってから再度お試しください。" }] }]);
    } finally {
      setIsChatLoading(false);
    }
  };

  // ------------------------------------------
  // Renderers
  // ------------------------------------------
  const renderToast = () => {
    if (!toastMessage) return null;
    return (
      <div className="fixed top-5 left-1/2 transform -translate-x-1/2 z-50 bg-gray-800 text-white px-6 py-3 rounded-lg shadow-lg flex items-center space-x-2 animate-fade-in">
        <AlertTriangle size={20} className="text-yellow-400" />
        <span>{toastMessage}</span>
      </div>
    );
  };

  const renderHome = () => (
    <div className="max-w-2xl mx-auto space-y-8 fade-in">
      <div className="text-center space-y-4">
        <h1 className="text-3xl font-bold text-gray-800">Java Bronze 対策学習</h1>
        <p className="text-gray-600">実際の試験（CBT方式）を想定したモックテストアプリです。</p>
        {!authChecking && user && (
          <p className="text-xs text-gray-400 flex items-center justify-center">
            <CheckCircle size={14} className="mr-1 text-green-500" />
            学習データはクラウドに同期されています
          </p>
        )}
        {!authChecking && !user && (
          <p className="text-xs text-gray-400 flex items-center justify-center">
            <CheckCircle size={14} className="mr-1 text-green-500" />
            学習データはこのブラウザに保存されます
          </p>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Overall Test */}
        <button 
          onClick={startOverallTest}
          className="bg-white border-2 border-blue-100 p-6 rounded-xl shadow-sm hover:shadow-md hover:border-blue-400 transition-all flex flex-col items-center text-center group"
        >
          <div className="bg-blue-100 text-blue-600 p-4 rounded-full mb-4 group-hover:scale-110 transition-transform">
            <Timer size={32} />
          </div>
          <h2 className="text-xl font-bold text-gray-800 mb-2">総合テスト(模試)</h2>
          <p className="text-sm text-gray-500">本番と同じ60問・65分で出題。実力の最終確認に。</p>
        </button>

        {/* Weakness Review */}
        <button 
          onClick={startReviewTest}
          className="bg-white border-2 border-orange-100 p-6 rounded-xl shadow-sm hover:shadow-md hover:border-orange-400 transition-all flex flex-col items-center text-center group"
        >
          <div className="bg-orange-100 text-orange-600 p-4 rounded-full mb-4 group-hover:scale-110 transition-transform relative">
            <AlertTriangle size={32} />
            {wrongAnswerIds.length > 0 && (
              <span className="absolute -top-2 -right-2 bg-red-500 text-white text-xs font-bold w-6 h-6 rounded-full flex items-center justify-center">
                {wrongAnswerIds.length}
              </span>
            )}
          </div>
          <h2 className="text-xl font-bold text-gray-800 mb-2">弱点克服</h2>
          <p className="text-sm text-gray-500">過去に間違えた問題のみを出題します。苦手分野をなくしましょう。</p>
        </button>
      </div>

      {/* Category Select */}
      <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100 mt-8">
        <div className="flex items-center space-x-2 mb-6 text-gray-800">
          <BookOpen size={24} className="text-indigo-500" />
          <h2 className="text-xl font-bold">分野別学習</h2>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {CATEGORIES.map(cat => (
            <button
              key={cat}
              onClick={() => startCategoryTest(cat)}
              className="px-4 py-3 bg-gray-50 hover:bg-indigo-50 border border-gray-200 hover:border-indigo-300 text-gray-700 text-left rounded-lg transition-colors flex justify-between items-center"
            >
              <span>{cat}</span>
              <ChevronRight size={16} className="text-gray-400" />
            </button>
          ))}
        </div>
      </div>
    </div>
  );

  const renderQuiz = () => {
    if (currentQuestions.length === 0) return null;
    const currentQ = currentQuestions[currentIndex];
    const selectedOptions = userAnswers[currentQ.id] || [];
    const isAnswered = selectedOptions.length > 0;
    const isCorrect = checkCorrect(currentQ.correctAnswers, selectedOptions);

    return (
      <div className="max-w-6xl mx-auto flex flex-col h-[calc(100vh-120px)] fade-in">
        {/* Header / Progress */}
        <div className="flex justify-between items-center bg-white p-4 rounded-xl shadow-sm mb-4 border border-gray-100 shrink-0">
          <div className="text-sm font-semibold text-gray-500 bg-gray-100 px-3 py-1 rounded-full whitespace-nowrap overflow-hidden text-ellipsis max-w-[50%]">
            {quizType === 'review' ? '弱点克服モード' : quizType === 'overall' ? '総合テスト' : currentQ.category}
          </div>
          <div className="flex items-center space-x-4">
            {timeLeft !== null && (
              <div className={`flex items-center font-mono font-bold text-lg ${timeLeft < 300 ? 'text-red-500 animate-pulse' : 'text-gray-600'}`}>
                <Clock size={20} className="mr-1.5" />
                {Math.floor(timeLeft / 60).toString().padStart(2, '0')}:{(timeLeft % 60).toString().padStart(2, '0')}
              </div>
            )}
            <div className="text-gray-600 font-medium">
              問題 {currentIndex + 1} / {currentQuestions.length}
            </div>
          </div>
        </div>

        {/* Split Layout */}
        <div className="flex flex-col lg:flex-row gap-4 flex-grow overflow-hidden">
          
          {/* Left Pane: Question & Explanation */}
          <div className="lg:w-1/2 flex flex-col bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
            <div className="p-6 overflow-y-auto h-full flex-grow">
              <h2 className="text-lg md:text-xl font-semibold text-gray-800 mb-4 leading-relaxed">
                {currentQ.questionText}
                {currentQ.isMultipleChoice && (
                  <span className="ml-2 inline-block text-sm font-bold text-red-500 bg-red-50 px-2 py-1 rounded">（複数選択）</span>
                )}
              </h2>

              {currentQ.codeSnippet && (
                <div className="bg-slate-800 rounded-lg p-4 mb-6 overflow-x-auto">
                  <pre className="text-slate-100 font-mono text-sm md:text-base whitespace-pre">
                    <code>{currentQ.codeSnippet}</code>
                  </pre>
                </div>
              )}

              {/* Immediate Explanation (Category Mode Only) */}
              {showExplanation && (
                <div className="mt-6 bg-blue-50 border border-blue-200 rounded-xl p-5 fade-in shadow-inner">
                  <div className="flex items-center mb-3">
                    {isCorrect ? (
                      <span className="flex items-center text-green-600 font-extrabold text-xl bg-green-100 px-4 py-1 rounded-full">
                        <CheckCircle size={24} className="mr-2" /> 正解！
                      </span>
                    ) : (
                      <span className="flex items-center text-red-600 font-extrabold text-xl bg-red-100 px-4 py-1 rounded-full">
                        <XCircle size={24} className="mr-2" /> 不正解...
                      </span>
                    )}
                  </div>
                  <h3 className="font-bold text-gray-800 mb-1 border-b border-blue-200 pb-1">解説</h3>
                  <p className="text-gray-700 leading-relaxed text-sm md:text-base">{currentQ.explanation}</p>
                </div>
              )}
            </div>
          </div>

          {/* Right Pane: Options & Controls */}
          <div className="lg:w-1/2 flex flex-col bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
            <div className="p-6 overflow-y-auto flex-grow">
              <div className="space-y-3">
                {currentQ.options.map((opt, idx) => {
                  const isSelected = selectedOptions.includes(idx);
                  const isCorrectOption = currentQ.correctAnswers.includes(idx);
                  
                  // Style logic based on whether explanation is shown
                  let labelClass = "border-gray-200 hover:border-blue-200 hover:bg-gray-50 cursor-pointer";
                  if (showExplanation) {
                    if (isCorrectOption) {
                      labelClass = "border-green-500 bg-green-50 shadow-sm"; // Correct answer
                    } else if (isSelected && !isCorrectOption) {
                      labelClass = "border-red-500 bg-red-50 shadow-sm"; // Wrong selected
                    } else {
                      labelClass = "border-gray-200 opacity-60 cursor-default"; // Unselected wrong
                    }
                  } else if (isSelected) {
                    labelClass = "border-blue-500 bg-blue-50 shadow-sm";
                  }

                  return (
                    <label 
                      key={idx} 
                      className={`flex items-start p-4 rounded-lg border-2 transition-all ${labelClass}`}
                    >
                      <div className="flex-shrink-0 mt-0.5 mr-4">
                        {currentQ.isMultipleChoice ? (
                          <input 
                            type="checkbox" 
                            checked={isSelected}
                            disabled={showExplanation}
                            onChange={() => handleOptionToggle(currentQ.id, idx, true)}
                            className="w-5 h-5 text-blue-600 rounded border-gray-300 focus:ring-blue-500 disabled:opacity-70"
                          />
                        ) : (
                          <input 
                            type="radio" 
                            name={`question-${currentQ.id}`}
                            checked={isSelected}
                            disabled={showExplanation}
                            onChange={() => handleOptionToggle(currentQ.id, idx, false)}
                            className="w-5 h-5 text-blue-600 border-gray-300 focus:ring-blue-500 disabled:opacity-70"
                          />
                        )}
                      </div>
                      <span className="text-gray-700 md:text-lg select-none block w-full">{opt}</span>
                    </label>
                  );
                })}
              </div>
            </div>

            {/* Footer Navigation */}
            <div className="bg-gray-50 p-4 border-t border-gray-200 shrink-0 flex justify-between items-center">
              {quizType === 'category' ? (
                <>
                  <div className="text-xs md:text-sm text-gray-500 font-medium">※分野別学習では前の問題に戻れません</div>
                  {!showExplanation ? (
                    <button
                      onClick={handleCheckAnswer}
                      disabled={!isAnswered}
                      className={`px-8 py-3 rounded-lg font-bold transition-colors shadow-sm ${
                        isAnswered 
                          ? 'bg-blue-600 hover:bg-blue-700 text-white' 
                          : 'bg-gray-300 text-gray-500 cursor-not-allowed'
                      }`}
                    >
                      回答する
                    </button>
                  ) : (
                    currentIndex === currentQuestions.length - 1 ? (
                      <button
                        onClick={handleSubmit}
                        className="flex items-center px-8 py-3 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg font-bold shadow-md transition-colors"
                      >
                        結果を見る <Award size={20} className="ml-2" />
                      </button>
                    ) : (
                      <button
                        onClick={handleNext}
                        className="flex items-center px-8 py-3 bg-green-600 hover:bg-green-700 text-white rounded-lg font-bold shadow-md transition-colors"
                      >
                        次の問題へ <ChevronRight size={20} className="ml-1" />
                      </button>
                    )
                  )}
                </>
              ) : (
                <>
                  <button
                    onClick={handlePrev}
                    disabled={currentIndex === 0}
                    className={`flex items-center px-6 py-3 rounded-lg font-medium transition-colors ${
                      currentIndex === 0 
                        ? 'bg-gray-200 text-gray-400 cursor-not-allowed' 
                        : 'bg-white text-gray-700 hover:bg-gray-100 shadow-sm border border-gray-300'
                    }`}
                  >
                    <ChevronLeft size={20} className="mr-2" />
                    前へ
                  </button>

                  {currentIndex === currentQuestions.length - 1 ? (
                    <button
                      onClick={handleSubmit}
                      className="flex items-center px-8 py-3 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-bold shadow-md transition-colors"
                    >
                      テスト終了 <Award size={20} className="ml-2" />
                    </button>
                  ) : (
                    <button
                      onClick={handleNext}
                      className="flex items-center px-6 py-3 bg-white text-gray-700 hover:bg-gray-100 shadow-sm border border-gray-300 rounded-lg font-medium transition-colors"
                    >
                      次へ <ChevronRight size={20} className="ml-2" />
                    </button>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  };

  const renderResult = () => {
    // Calculate Score
    let correctCount = 0;
    const results = currentQuestions.map(q => {
      const uAns = userAnswers[q.id] || [];
      const isCorrect = checkCorrect(q.correctAnswers, uAns);
      if (isCorrect) correctCount++;
      return { question: q, userAns: uAns, isCorrect };
    });

    const scorePercent = Math.round((correctCount / currentQuestions.length) * 100);
    const isPass = scorePercent >= 60; // 60% passing mark

    return (
      <div className="max-w-4xl mx-auto fade-in pb-12">
        {/* Score Header */}
        <div className="bg-white rounded-xl shadow-sm p-8 text-center mb-8 border border-gray-100">
          <h2 className="text-2xl font-bold text-gray-800 mb-2">テスト結果</h2>
          <div className="my-6">
            <span className={`text-6xl font-extrabold ${isPass ? 'text-green-500' : 'text-red-500'}`}>
              {scorePercent}%
            </span>
          </div>
          <p className="text-lg text-gray-600 mb-6">
            {currentQuestions.length}問中 {correctCount}問 正解
          </p>
          
          <div className={`inline-flex items-center px-6 py-2 rounded-full font-bold text-lg ${
            isPass ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'
          }`}>
            {isPass ? (
              <><CheckCircle className="mr-2" size={24}/> 合格ラインクリア！</>
            ) : (
              <><XCircle className="mr-2" size={24}/> 不合格...復習しましょう</>
            )}
          </div>
        </div>

        {/* Detailed Review */}
        <div className="space-y-6">
          <h3 className="text-xl font-bold text-gray-800 flex items-center">
            <BookOpen className="mr-2" size={24} /> 詳細な解説
          </h3>
          
          {results.map((res, index) => (
            <div key={res.question.id} className={`bg-white rounded-xl shadow-sm overflow-hidden border-l-8 ${res.isCorrect ? 'border-green-500' : 'border-red-500'}`}>
              <div className="p-6">
                <div className="flex justify-between items-start mb-4">
                  <h4 className="text-lg font-bold text-gray-800">
                    問題 {index + 1} <span className="text-sm font-normal text-gray-500 ml-2">({res.question.category})</span>
                  </h4>
                  {res.isCorrect ? (
                    <span className="flex items-center text-green-600 font-bold bg-green-50 px-3 py-1 rounded-full text-sm">
                      <CheckCircle size={16} className="mr-1" /> 正解
                    </span>
                  ) : (
                    <span className="flex items-center text-red-600 font-bold bg-red-50 px-3 py-1 rounded-full text-sm">
                      <XCircle size={16} className="mr-1" /> 不正解
                    </span>
                  )}
                </div>
                
                <p className="text-gray-700 mb-4">{res.question.questionText}</p>
                
                {res.question.codeSnippet && (
                  <div className="bg-slate-800 rounded-lg p-4 mb-4 overflow-x-auto">
                    <pre className="text-slate-100 font-mono text-sm whitespace-pre">
                      <code>{res.question.codeSnippet}</code>
                    </pre>
                  </div>
                )}

                {/* Answers Display */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6 text-sm">
                  <div className="bg-gray-50 p-4 rounded-lg border border-gray-200">
                    <span className="block font-bold text-gray-500 mb-2">あなたの回答:</span>
                    {res.userAns.length > 0 ? (
                      <ul className="list-disc pl-5 text-gray-700">
                        {res.userAns.map(idx => (
                          <li key={idx} className={res.question.correctAnswers.includes(idx) ? '' : 'text-red-500 font-semibold'}>
                            {res.question.options[idx]}
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <span className="text-red-500 font-semibold">未回答</span>
                    )}
                  </div>
                  
                  <div className="bg-blue-50 p-4 rounded-lg border border-blue-100">
                    <span className="block font-bold text-blue-600 mb-2">正解:</span>
                    <ul className="list-disc pl-5 text-gray-800">
                      {res.question.correctAnswers.map(idx => (
                        <li key={idx} className="font-semibold">{res.question.options[idx]}</li>
                      ))}
                    </ul>
                  </div>
                </div>

                {/* Explanation */}
                <div className="bg-yellow-50 p-4 rounded-lg border border-yellow-100">
                  <span className="block font-bold text-yellow-800 mb-1">解説</span>
                  <p className="text-gray-700 text-sm leading-relaxed">{res.question.explanation}</p>
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Bottom Actions */}
        <div className="mt-8 flex justify-center space-x-4">
          <button 
            onClick={returnHome}
            className="flex items-center px-6 py-3 bg-white text-gray-700 hover:bg-gray-50 border border-gray-300 rounded-lg shadow-sm font-semibold transition-colors"
          >
            <Home size={20} className="mr-2" /> ホームへ戻る
          </button>
          
          <button 
            onClick={() => {
              if(quizType === 'review') {
                startReviewTest();
              } else if (quizType === 'category') {
                startCategoryTest(currentQuestions[0].category);
              } else {
                startOverallTest();
              }
            }}
            className="flex items-center px-6 py-3 bg-blue-600 hover:bg-blue-700 text-white rounded-lg shadow-sm font-semibold transition-colors"
          >
            <RotateCcw size={20} className="mr-2" /> もう一度挑戦する
          </button>
        </div>
      </div>
    );
  };

  const renderChatBot = () => {
    return (
      <>
        {/* Floating Action Button */}
        <button
          onClick={() => setIsChatOpen(!isChatOpen)}
          className={`fixed bottom-6 right-6 p-4 rounded-full shadow-2xl text-white transition-all transform hover:scale-110 z-50 ${isChatOpen ? 'bg-red-500 hover:bg-red-600 rotate-90' : 'bg-indigo-600 hover:bg-indigo-700 hover:-translate-y-1'}`}
        >
          {isChatOpen ? <X size={28} /> : <MessageCircle size={28} />}
        </button>

        {/* Chat Window */}
        {isChatOpen && (
          <div className="fixed bottom-24 right-6 w-80 md:w-96 h-[500px] bg-white rounded-2xl shadow-2xl border border-gray-200 flex flex-col z-50 animate-fade-in overflow-hidden">
            {/* Header */}
            <div className="bg-indigo-600 text-white p-4 flex justify-between items-center shrink-0">
              <div className="flex items-center space-x-2">
                <Sparkles size={20} className="text-yellow-300" />
                <h3 className="font-bold">AIチューターに質問</h3>
              </div>
            </div>

            {/* API Key Settings */}
            <div className="px-4 py-2 bg-indigo-50 border-b border-indigo-100 text-xs flex items-center justify-between shrink-0">
              <span className="text-indigo-900">{hasApiKey ? 'Gemini APIキー：設定済み' : 'Gemini APIキー：未設定（AIへの質問に必要です）'}</span>
              <button onClick={() => setShowKeyForm(!showKeyForm)} className="text-indigo-600 font-bold underline shrink-0 ml-2">{showKeyForm ? '閉じる' : 'APIキー設定'}</button>
            </div>
            {showKeyForm && (
              <div className="p-3 bg-white border-b border-gray-200 shrink-0 space-y-2">
                <input
                  type="password"
                  value={apiKeyInput}
                  onChange={(e) => setApiKeyInput(e.target.value)}
                  placeholder="Gemini APIキーを入力"
                  className="w-full p-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
                <div className="flex space-x-2">
                  <button
                    onClick={() => { if (apiKeyInput.trim()) { try { localStorage.setItem(LS_API_KEY, apiKeyInput.trim()); } catch (e) {} setHasApiKey(true); setApiKeyInput(''); setShowKeyForm(false); } }}
                    className="flex-1 bg-indigo-600 text-white py-1.5 rounded-lg text-xs font-bold hover:bg-indigo-700"
                  >保存する</button>
                  {hasApiKey && (
                    <button
                      onClick={() => { try { localStorage.removeItem(LS_API_KEY); } catch (e) {} setHasApiKey(false); }}
                      className="flex-1 bg-gray-200 text-gray-700 py-1.5 rounded-lg text-xs font-bold hover:bg-gray-300"
                    >削除する</button>
                  )}
                </div>
                <p className="text-[11px] text-gray-500 leading-relaxed">キーはこのブラウザ内にのみ保存されます。取得方法：Google AI Studio（aistudio.google.com）で無料で発行できます。</p>
              </div>
            )}

            {/* Messages Area */}
            <div className="flex-grow overflow-y-auto p-4 space-y-4 bg-gray-50">
              {chatHistory.map((msg, idx) => (
                <div key={idx} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                  <div className={`flex max-w-[85%] ${msg.role === 'user' ? 'flex-row-reverse' : 'flex-row'}`}>
                    <div className={`shrink-0 w-8 h-8 rounded-full flex items-center justify-center mt-1 ${msg.role === 'user' ? 'bg-blue-500 ml-2' : 'bg-indigo-100 mr-2'}`}>
                      {msg.role === 'user' ? <User size={16} className="text-white" /> : <Bot size={18} className="text-indigo-600" />}
                    </div>
                    <div className={`p-3 rounded-2xl text-sm whitespace-pre-wrap shadow-sm ${
                      msg.role === 'user' 
                        ? 'bg-blue-500 text-white rounded-tr-none' 
                        : 'bg-white text-gray-800 border border-gray-100 rounded-tl-none'
                    }`}>
                      {msg.parts[0].text}
                    </div>
                  </div>
                </div>
              ))}
              {isChatLoading && (
                <div className="flex justify-start">
                  <div className="flex flex-row max-w-[85%]">
                    <div className="shrink-0 w-8 h-8 rounded-full flex items-center justify-center mt-1 bg-indigo-100 mr-2">
                      <Bot size={18} className="text-indigo-600" />
                    </div>
                    <div className="p-4 rounded-2xl bg-white border border-gray-100 rounded-tl-none shadow-sm flex space-x-1 items-center">
                      <div className="w-2 h-2 bg-gray-400 rounded-full animate-bounce" style={{ animationDelay: '0ms' }}></div>
                      <div className="w-2 h-2 bg-gray-400 rounded-full animate-bounce" style={{ animationDelay: '150ms' }}></div>
                      <div className="w-2 h-2 bg-gray-400 rounded-full animate-bounce" style={{ animationDelay: '300ms' }}></div>
                    </div>
                  </div>
                </div>
              )}
              <div ref={chatEndRef} />
            </div>

            {/* Input Area */}
            <div className="p-3 bg-white border-t border-gray-200 shrink-0">
              <div className="flex items-center space-x-2">
                <input
                  type="text"
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  onKeyPress={(e) => e.key === 'Enter' && handleSendMessage()}
                  placeholder={mode === 'quiz' ? "この問題について質問する..." : "Javaについて質問する..."}
                  className="flex-grow p-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500 text-sm"
                  disabled={isChatLoading}
                />
                <button
                  onClick={handleSendMessage}
                  disabled={!chatInput.trim() || isChatLoading}
                  className="p-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 disabled:bg-gray-300 disabled:cursor-not-allowed transition-colors"
                >
                  <Send size={20} />
                </button>
              </div>
            </div>
          </div>
        )}
      </>
    );
  };

  if (authChecking) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="animate-spin rounded-full h-12 w-12 border-4 border-blue-500 border-t-transparent"></div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 text-gray-800 font-sans">
      {renderToast()}
      
      {/* Global Navbar */}
      <header className="bg-white shadow-sm sticky top-0 z-40 border-b border-gray-200">
        <div className="max-w-5xl mx-auto px-4 h-16 flex items-center justify-between">
          <div 
            className="flex items-center text-blue-600 font-bold text-xl cursor-pointer"
            onClick={returnHome}
          >
            <Award size={28} className="mr-2" />
            <span>Java Bronze CBT</span>
          </div>
          
          <div className="flex items-center space-x-4">
            {mode === 'quiz' && timeLeft !== null && (
              <div className={`font-mono font-bold flex items-center px-3 py-1 rounded-full border ${timeLeft < 60 ? 'bg-red-50 text-red-500 border-red-200 animate-pulse' : 'bg-gray-100 text-gray-700 border-gray-200'}`}>
                <Timer size={16} className="mr-2" /> {formatTime(timeLeft)}
              </div>
            )}
            
            {user && (
              <div className="text-xs text-gray-500 hidden sm:block">
                User ID: {user.uid.substring(0,8)}...
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="max-w-5xl mx-auto px-4 py-8">
        {mode === 'home' && renderHome()}
        {mode === 'quiz' && renderQuiz()}
        {mode === 'result' && renderResult()}
      </main>

      {/* AI ChatBot UI */}
      {renderChatBot()}

      {/* Custom Styles for animations */}
      <style dangerouslySetInnerHTML={{__html: `
        .fade-in {
          animation: fadeIn 0.4s ease-in-out;
        }
        .animate-fade-in {
          animation: fadeInDown 0.3s ease-out;
        }
        @keyframes fadeIn {
          from { opacity: 0; transform: translateY(10px); }
          to { opacity: 1; transform: translateY(0); }
        }
        @keyframes fadeInDown {
          from { opacity: 0; transform: translate(-50%, -20px); }
          to { opacity: 1; transform: translate(-50%, 0); }
        }
      `}} />
    </div>
  );
}