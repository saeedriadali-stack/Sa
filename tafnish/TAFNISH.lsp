;;; ===========================================================================
;;;  TAFNISH.lsp  (version 2)  -  Finishing of land-settlement block sheets
;;;  AutoCAD / Civil 3D 2015 and later (plain AutoLISP + Visual LISP).
;;;
;;;  The file is pure ASCII on purpose: Arabic words written into the drawing
;;;  are stored as \U+XXXX codes, so the file loads the same way in every
;;;  AutoCAD version and Windows language.
;;;
;;;  Drawing units are METRES (grid coordinates E, N).
;;;  Layers, colours and text heights follow the model sheet (block 35, 1:1000).
;;;
;;;  Commands
;;;    TF        ONE COMMAND, NO QUESTIONS: select the parcels and the whole
;;;              sheet is finished (frame with empty data fields)
;;;    TFALL     the same, but asks how to number parcels and points
;;;    TFDATA    sheet data (governorate, town, block name/number, names ...)
;;;    TFFRAME   frame chosen automatically (sheet size + scale), grid,
;;;              north arrow and all fixed/variable sheet texts
;;;    TFPARCEL  parcel numbers + areas (auto order / existing texts / pick)
;;;    TFDIST    side lengths (shared sides once), arranged without overlap
;;;    TFPTS     corner point circles + numbers (sequential or survey numbers)
;;;    TFADJ     name of a neighbouring block (two lines)
;;;    TFROAD    road label along two picked points
;;;    TFCTABLE  coordinates table of the numbered points (+ CSV file)
;;;    TFATABLE  areas table of the numbered parcels (+ CSV file)
;;;    TFCLEAR   erase what TAFNISH has drawn (by kind)
;;;    TFSET     settings (text heights, decimals ...)
;;;    TFLAY     create the finishing layers
;;;
;;;  EDIT THE LISTS BELOW to match the approved finishing specification.
;;; ===========================================================================

(vl-load-com)

;;; --- layers:  key  layer-name  layer-colour  entity-colour (nil = ByLayer) ---
(setq *tf:layers*
  '(("PARCEL" "B-PARCEL"           1   nil)  ; parcel boundaries
    ("PNO"    "Num-Parcel"         7   nil)  ; parcel numbers
    ("AREA"   "parcel area1"       7   3)    ; parcel areas
    ("DIST"   "Dimension"          50  2)    ; side lengths
    ("PT"     "Circle"             141 nil)  ; corner point circles
    ("PTNO"   "Description-Points" 8   150)  ; corner point numbers
    ("GRID"   "grid"               1   8)    ; grid crosses
    ("GRIDT"  "grid"               1   7)    ; grid ticks and coordinates
    ("FRAME"  "frame"              7   nil)  ; frame, sheet texts, north arrow
    ("ROAD"   "Rode name"          7   nil)  ; road names
    ("TABLE"  "TF-TABLE"           7   nil)  ; tables
    ("CHECK"  "TF-CHECK"           6   nil))); marks on labels to check by hand

;;; --- default settings (heights and sizes are PAPER millimetres) -------------
(setq *tf:defaults*
  '(("SCALE"      . 1000.0)  ; plot scale 1:1000 (TFFRAME sets it automatically)
    ("K"          . 1.0)     ; sheet text factor (set by TFFRAME)
    ("H_PNO"      . 3.0)     ; parcel number text height
    ("H_AREA"     . 2.0)     ; area text height
    ("AREA_ON"    . 1.0)     ; 1 = write area under parcel number, 0 = no
    ("H_DIST"     . 1.2)     ; side length text height
    ("H_PT"       . 1.2)     ; point number text height
    ("R_PT"       . 0.75)    ; point circle radius
    ("H_TABLE"    . 2.5)     ; table text height
    ("H_ROAD"     . 2.0)     ; road name text height
    ("DEC_DIST"   . 2.0)     ; decimals of side lengths
    ("DEC_AREA"   . 0.0)     ; decimals of areas
    ("DEC_COORD"  . 2.0)     ; decimals of coordinates
    ("MIN_DIST"   . 0.05)    ; sides shorter than this get no length (metres)
    ("OBST_TEXT"  . 1.0)     ; 1 = keep clear of texts already in the drawing
    ("MAXSHEET"   . 4.0)     ; largest sheet: 0=A4 1=A3 2=A2 3=A1 4=A0
    ("PAPER_MM"   . 10.0)    ; paper edge to outer frame
    ("TABLE_ROWS" . 40.0)))  ; rows per table column before it wraps

(setq *tf:setlist*
  '(("H_PNO"      "Parcel number text height (paper mm)")
    ("H_AREA"     "Area text height (paper mm)")
    ("AREA_ON"    "Write area under parcel number (1 = yes, 0 = no)")
    ("H_DIST"     "Side length text height (paper mm)")
    ("H_PT"       "Point number text height (paper mm)")
    ("R_PT"       "Point circle radius (paper mm)")
    ("H_ROAD"     "Road name text height (paper mm)")
    ("H_TABLE"    "Table text height (paper mm)")
    ("DEC_DIST"   "Decimals of side lengths")
    ("DEC_AREA"   "Decimals of areas")
    ("DEC_COORD"  "Decimals of coordinates")
    ("MIN_DIST"   "Shortest side that gets a length (m)")
    ("OBST_TEXT"  "Keep clear of texts already in the drawing (1 = yes, 0 = no)")
    ("MAXSHEET"   "Largest sheet (0=A4 1=A3 2=A2 3=A1 4=A0)")
    ("PAPER_MM"   "Paper edge to outer frame (paper mm)")
    ("TABLE_ROWS" "Table rows before wrapping to a new column")
    ("SCALE"      "Plot scale 1:  (normally set by TFFRAME)")))

;;; --- sheets (name long-side short-side, mm) and scales tried by TFFRAME ------
(setq *tf:sheets* '(("A4" 297.0 210.0) ("A3" 420.0 297.0) ("A2" 594.0 420.0)
                    ("A1" 841.0 594.0) ("A0" 1189.0 841.0)))
(setq *tf:scales* '(500 1000 1250 2500 5000 10000))

;;; --- sheet data asked by TFDATA:  key  prompt  default ----------------------
(setq *tf:datalist*
  '(("GOV"     "Governorate"                          "")
    ("TOWN"    "Town / village"                       "")
    ("BNAME"   "Block name"                           "")
    ("BNO"     "Block number"                         "")
    ("DATE1"   "Demarcation from (date)"              "")
    ("DATE2"   "Demarcation to (date)"                "")
    ("OFFICER" "Settlement officer (name)"            "")
    ("FIELD"   "Field measurements by"                "")
    ("CALC"    "Computations and drafting by"         "")
    ("AUDIT"   "Checked by (department)"              "")
    ("AUDITN"  "Checked by (names)"                   "")
    ("CHAIR"   "Head of the Land Authority (name)"    "")
    ("RM"      "Type of the points not described"     "RM")))

;;; --- fixed texts of the sheet ------------------------------------------------
;;; A part that starts with $ is replaced by sheet data ($AREA and $COUNT are
;;; computed from the numbered parcels).
(setq *tf:head*  '("\\U+062F\\U+0648\\U+0644\\U+0640\\U+0640\\U+0640\\U+0640\\U+0629 \\U+0641\\U+0644\\U+0633\\U+0637\\U+064A\\U+0646" "\\U+0633\\U+0644\\U+0637\\U+0629 \\U+0627\\U+0644\\U+0623\\U+0631\\U+0627\\U+0636\\U+064A"))
(setq *tf:title* '(("\\U+0627\\U+0644\\U+0645\\U+062D\\U+0627\\U+0641\\U+0638\\U+0629 : " "$GOV")
                   ("\\U+0627\\U+0644\\U+0628\\U+0644\\U+062F\\U+0629 : " "$TOWN")
                   ("\\U+0627\\U+0633\\U+0645 \\U+0627\\U+0644\\U+062D\\U+0648\\U+0636 : " "$BNAME")
                   ("\\U+0631\\U+0642\\U+0645 \\U+0627\\U+0644\\U+062D\\U+0648\\U+0636 : " "$BNO")))
(setq *tf:notes* '(("\\U+0627\\U+0644\\U+0645\\U+0644\\U+0627\\U+062D\\U+0638\\U+0627\\U+062A :")
                   ("\\U+0627\\U+0644\\U+062A\\U+062D\\U+062F\\U+064A\\U+062F : \\U+0645\\U+0646 " "$DATE1" " \\U+0627\\U+0644\\U+0649 " "$DATE2")
                   ("\\U+0645\\U+0623\\U+0645\\U+0648\\U+0631 \\U+0627\\U+0644\\U+062A\\U+0633\\U+0648\\U+064A\\U+0629 : " "$OFFICER")
                   ("\\U+0627\\U+0644\\U+0642\\U+064A\\U+0627\\U+0633\\U+0627\\U+062A \\U+0627\\U+0644\\U+0645\\U+064A\\U+062F\\U+0627\\U+0646\\U+064A\\U+0629 : " "$FIELD")
                   ("\\U+0627\\U+0644\\U+062D\\U+0633\\U+0627\\U+0628\\U+0627\\U+062A \\U+0648\\U+0627\\U+0644\\U+062A\\U+0631\\U+0633\\U+064A\\U+0645 : " "$CALC")
                   ("\\U+0627\\U+0644\\U+062A\\U+062F\\U+0642\\U+064A\\U+0642 : " "$AUDIT")
                   ("$AUDITN")
                   ("\\U+0645\\U+0633\\U+0627\\U+062D\\U+0629 \\U+0627\\U+0644\\U+062D\\U+0648\\U+0636 : " "$AREA" " \\U+062F\\U+0648\\U+0646\\U+0645 \\U+0645\\U+062A\\U+0631\\U+064A")
                   ("\\U+0639\\U+062F\\U+062F \\U+0642\\U+0637\\U+0639 \\U+0627\\U+0644\\U+062D\\U+0648\\U+0636 : " "$COUNT" " \\U+0642\\U+0637\\U+0639\\U+0629")
                   ("\\U+062C\\U+0645\\U+064A\\U+0639 \\U+0627\\U+0644\\U+0646\\U+0642\\U+0627\\U+0637 \\U+063A\\U+064A\\U+0631 \\U+0627\\U+0644\\U+0645\\U+0648\\U+0635\\U+0648\\U+0641\\U+0629 \\U+0647\\U+064A " "$RM")
                   ("\\U+062C\\U+0645\\U+064A\\U+0639 \\U+0627\\U+0644\\U+062D\\U+062F\\U+0648\\U+062F \\U+063A\\U+064A\\U+0631 \\U+0627\\U+0644\\U+0645\\U+0648\\U+0635\\U+0648\\U+0641\\U+0629 \\U+063A\\U+064A\\U+0631 \\U+0638\\U+0627\\U+0647\\U+0631\\U+0629 \\U+0639\\U+0644\\U+0649 \\U+0627\\U+0644\\U+0637\\U+0628\\U+064A\\U+0639\\U+0629")))
(setq *tf:sign1* "%%u\\U+0631\\U+0626\\U+064A\\U+0633 \\U+0633\\U+0644\\U+0637\\U+0629 \\U+0627\\U+0644\\U+0623\\U+0631\\U+0627\\U+0636\\U+064A")
(setq *tf:sign2* "%%u\\U+0642\\U+0627\\U+0636\\U+064A \\U+0627\\U+0644\\U+062A\\U+0633\\U+0648\\U+064A\\U+0629")
(setq *tf:w-scale* "\\U+0645\\U+0642\\U+064A\\U+0627\\U+0633 \\U+0627\\U+0644\\U+0631\\U+0633\\U+0645 : ")
(setq *tf:w-north* "\\U+0634")
(setq *tf:w-block* "\\U+062D\\U+0648\\U+0636 ")
(setq *tf:w-road1* "\\U+0637\\U+0631\\U+064A\\U+0642 \\U+0639\\U+0631\\U+0636 ")
(setq *tf:w-road2* " \\U+0645\\U+062A\\U+0631")
(setq *tf:w-ctab*  "\\U+062C\\U+062F\\U+0648\\U+0644 \\U+0627\\U+0644\\U+0625\\U+062D\\U+062F\\U+0627\\U+062B\\U+064A\\U+0627\\U+062A")
(setq *tf:w-ctabh* '("\\U+0631\\U+0642\\U+0645 \\U+0627\\U+0644\\U+0646\\U+0642\\U+0637\\U+0629" "\\U+0634\\U+0631\\U+0642\\U+064A\\U+0627\\U+062A" "\\U+0634\\U+0645\\U+0627\\U+0644\\U+064A\\U+0627\\U+062A"))
(setq *tf:w-atab*  "\\U+062C\\U+062F\\U+0648\\U+0644 \\U+0627\\U+0644\\U+0645\\U+0633\\U+0627\\U+062D\\U+0627\\U+062A")
(setq *tf:w-atabh* '("\\U+0631\\U+0642\\U+0645 \\U+0627\\U+0644\\U+0642\\U+0637\\U+0639\\U+0629" "\\U+0627\\U+0644\\U+0645\\U+0633\\U+0627\\U+062D\\U+0629 \\U+06452" "\\U+0627\\U+0644\\U+0645\\U+0633\\U+0627\\U+062D\\U+0629 \\U+062F\\U+0648\\U+0646\\U+0645"))
(setq *tf:w-total* "\\U+0627\\U+0644\\U+0645\\U+062C\\U+0645\\U+0648\\U+0639")

;;; attribute tag that holds the point number in the survey point blocks
(setq *tf:survey-tag* "POINT")

;;; ===========================================================================
;;;  settings and small helpers
;;; ===========================================================================

(defun tf:doc () (vla-get-ActiveDocument (vlax-get-acad-object)))

(defun tf:get (key / v)
  (setq v (vlax-ldata-get "TAFNISH" key))
  (if (null v) (cdr (assoc key *tf:defaults*)) v))

(defun tf:put (key val) (vlax-ldata-put "TAFNISH" key val) val)

(defun tf:dget (key / v)
  (setq v (vlax-ldata-get "TAFNISH" (strcat "D_" key)))
  (if (null v) (caddr (assoc key *tf:datalist*)) v))

;; paper millimetres -> drawing units (metres)
(defun tf:mm (mm) (* mm (/ (tf:get "SCALE") 1000.0)))
(defun tf:h (key) (tf:mm (tf:get key)))

(defun tf:2d (p) (list (car p) (cadr p)))

(defun tf:key (p dec)
  (strcat (rtos (car p) 2 dec) "," (rtos (cadr p) 2 dec)))

(defun tf:head (lst n / r)
  (while (and lst (> n 0))
    (setq r (cons (car lst) r) lst (cdr lst) n (1- n)))
  (reverse r))

(defun tf:pick (lst idx)
  (mapcar '(lambda (j) (nth j lst)) idx))

;; angle of a text that stays readable from the bottom / right of the sheet
(defun tf:readable (a)
  (setq a (rem a (* 2.0 pi)))
  (if (< a 0.0) (setq a (+ a (* 2.0 pi))))
  (if (and (> a (+ (/ pi 2.0) 1e-6)) (<= a (+ (* 1.5 pi) 1e-6)))
    (- a pi)
    a))

(defun tf:lay (key / rec name)
  (setq rec (assoc key *tf:layers*)
        name (cadr rec))
  (if (not (tblsearch "LAYER" name))
    (entmake
      (list '(0 . "LAYER")
            '(100 . "AcDbSymbolTableRecord")
            '(100 . "AcDbLayerTableRecord")
            (cons 2 name)
            '(70 . 0)
            (cons 62 (caddr rec))
            '(6 . "Continuous"))))
  name)

(defun tf:col (key) (cadddr (assoc key *tf:layers*)))

(defun tf:style ()
  (if (not (tblsearch "STYLE" "TF-ARABIC"))
    (entmake
      (list '(0 . "STYLE")
            '(100 . "AcDbSymbolTableRecord")
            '(100 . "AcDbTextStyleTableRecord")
            '(2 . "TF-ARABIC")
            '(70 . 0)
            '(40 . 0.0)
            '(41 . 1.0)
            '(50 . 0.0)
            '(71 . 0)
            '(42 . 2.5)
            '(3 . "arial.ttf")
            '(4 . ""))))
  "TF-ARABIC")

;;; --- what TAFNISH draws is tagged, so it can be found and replaced ----------
;;;   P:<no>          parcel polyline that carries a parcel number
;;;   N:<no>          point circle that carries a point number
;;;   G-PTNO:<no>     number text of that point (plain G-PTNO in older drawings)
;;;   G-PNO:<handle>  G-AREA:<handle>  G-DIST  G-FRAME  G-FLAG
;;;   A-ADJ  A-ROAD   T-TABLE

(defun tf:xd (kind)
  (list -3 (list "TAFNISH" (cons 1000 kind))))

(defun tf:xdget (e / x)
  (if (setq x (cdr (assoc -3 (entget e '("TAFNISH")))))
    (cdr (assoc 1000 (cdr (car x))))))

;; erase tagged objects whose tag matches the wcmatch pattern PAT
(defun tf:erase (pat / ss i e k n)
  (setq n 0)
  (if (setq ss (ssget "_X" '((-3 ("TAFNISH")))))
    (progn
      (setq i 0)
      (repeat (sslength ss)
        (setq e (ssname ss i)
              i (1+ i)
              k (tf:xdget e))
        (if (and k (wcmatch k pat))
          (progn (entdel e) (setq n (1+ n)))))))
  n)

;; erase the number / area labels that belong to the parcels in HANDLES
(defun tf:erase-owned (handles / ss i e k p)
  (if (setq ss (ssget "_X" '((-3 ("TAFNISH")))))
    (progn
      (setq i 0)
      (repeat (sslength ss)
        (setq e (ssname ss i)
              i (1+ i)
              k (tf:xdget e))
        (if (and k (wcmatch k "G-PNO:*,G-AREA:*"))
          (progn
            (setq p (vl-string-search ":" k))
            (if (member (substr k (+ p 2)) handles) (entdel e))))))))

;; just: 0 left baseline, 1 middle centre, 2 right baseline, 3 centre baseline
(defun tf:text (pt h str ang lay just col kind / p)
  (setq p (list (car pt) (cadr pt) 0.0))
  (entmake
    (append
      (list '(0 . "TEXT") (cons 8 lay))
      (if col (list (cons 62 col)))
      (list (cons 10 p)
            (cons 40 h)
            (cons 1 str)
            (cons 50 ang)
            (cons 7 (tf:style)))
      (cond
        ((= just 1) (list '(72 . 1) (cons 11 p) '(73 . 2)))
        ((= just 2) (list '(72 . 2) (cons 11 p) '(73 . 0)))
        ((= just 3) (list '(72 . 1) (cons 11 p) '(73 . 0)))
        (T nil))
      (list (tf:xd kind)))))

(defun tf:line (p1 p2 lay col kind)
  (entmake
    (append
      (list '(0 . "LINE") (cons 8 lay))
      (if col (list (cons 62 col)))
      (list (list 10 (car p1) (cadr p1) 0.0)
            (list 11 (car p2) (cadr p2) 0.0)
            (tf:xd kind)))))

(defun tf:pline (pts closed lay width kind)
  (entmake
    (append
      (list '(0 . "LWPOLYLINE")
            '(100 . "AcDbEntity")
            (cons 8 lay)
            '(100 . "AcDbPolyline")
            (cons 90 (length pts))
            (cons 70 (if closed 1 0))
            (cons 43 width))
      (mapcar '(lambda (p) (list 10 (car p) (cadr p))) pts)
      (list (tf:xd kind)))))

(defun tf:circle (c r lay col kind)
  (entmake
    (append
      (list '(0 . "CIRCLE") (cons 8 lay))
      (if col (list (cons 62 col)))
      (list (list 10 (car c) (cadr c) 0.0)
            (cons 40 r)
            (tf:xd kind)))))

;; mark a label that could not be placed clear of everything
(defun tf:flag (c)
  (tf:circle c (tf:mm 2.5) (tf:lay "CHECK") nil "G-FLAG")
  (setq *tf:nflag* (1+ *tf:nflag*)))

(defun tf:report ()
  (if (> *tf:nflag* 0)
    (princ (strcat "\n" (itoa *tf:nflag*)
                   " label(s) had no free place and are marked with a circle on layer "
                   (tf:lay "CHECK") " - move them by hand."))
    (princ "\nAll labels were placed without overlap.")))

;;; --- command wrapper --------------------------------------------------------

;; *tf:active* tells that *tf:olderr* holds the handler to put back, also
;; when that handler is nil (the AutoCAD default)
(defun tf:begin ()
  (if (not *tf:active*)
    (setq *tf:olderr* *error*
          *tf:active* T))
  (setq *error* tf:err
        *tf:sv* (list (getvar "CMDECHO") (getvar "DIMZIN"))
        *tf:nflag* 0)
  (setvar "CMDECHO" 0)
  (setvar "DIMZIN" 0)
  (vla-StartUndoMark (tf:doc))
  (if (not (tblsearch "APPID" "TAFNISH")) (regapp "TAFNISH"))
  (tf:style))

(defun tf:end ()
  (if *tf:active* (setq *error* *tf:olderr*))
  (setq *tf:active* nil *tf:olderr* nil)
  (vla-EndUndoMark (tf:doc))
  (if *tf:sv*
    (progn
      (setvar "CMDECHO" (car *tf:sv*))
      (setvar "DIMZIN" (cadr *tf:sv*))))
  (setq *tf:sv* nil *tf:grid* nil *tf:quiet* nil)
  (princ))

(defun tf:err (msg)
  (if (not (member msg '("Function cancelled" "quit / exit abort" "console break")))
    (princ (strcat "\nTAFNISH error: " msg)))
  (tf:end))

;;; ===========================================================================
;;;  geometry
;;; ===========================================================================

(defun tf:rect (xa ya xb yb)
  (list (list xa ya) (list xb ya) (list xb yb) (list xa yb)))

;; the four corners of a text box: centre C, angle A, width W, height H
(defun tf:box (c a w h / ux uy vx vy)
  (setq ux (* 0.5 w (cos a))
        uy (* 0.5 w (sin a))
        vx (* -0.5 h (sin a))
        vy (* 0.5 h (cos a)))
  (list (list (- (car c) ux vx) (- (cadr c) uy vy))
        (list (- (+ (car c) ux) vx) (- (+ (cadr c) uy) vy))
        (list (+ (car c) ux vx) (+ (cadr c) uy vy))
        (list (+ (- (car c) ux) vx) (+ (- (cadr c) uy) vy))))

;; bounding box (minx miny maxx maxy) of a point list
(defun tf:bb (q)
  (list (apply 'min (mapcar 'car q))
        (apply 'min (mapcar 'cadr q))
        (apply 'max (mapcar 'car q))
        (apply 'max (mapcar 'cadr q))))

;; estimated width of a text
(defun tf:tw (str h) (* 0.8 h (strlen str)))

;; T when one edge direction of polygon A separates it from polygon B
(defun tf:sep (a b / sep p q nx ny da db i n)
  (setq n (length a) i 0)
  (while (and (not sep) (< i n))
    (setq p (nth i a)
          q (nth (rem (1+ i) n) a)
          nx (- (cadr p) (cadr q))
          ny (- (car q) (car p))
          i (1+ i))
    (if (> (+ (abs nx) (abs ny)) 1e-9)
      (progn
        (setq da (mapcar '(lambda (v) (+ (* nx (car v)) (* ny (cadr v)))) a)
              db (mapcar '(lambda (v) (+ (* nx (car v)) (* ny (cadr v)))) b))
        (if (or (< (apply 'max da) (apply 'min db))
                (< (apply 'max db) (apply 'min da)))
          (setq sep T)))))
  sep)

;; T when two convex shapes (box or 2-point segment) touch or overlap
(defun tf:hit (a b) (not (or (tf:sep a b) (tf:sep b a))))

(defun tf:centroid (pts / b a cx cy n i p q cr)
  (setq b (car pts) a 0.0 cx 0.0 cy 0.0 n (length pts) i 0)
  (repeat n
    (setq p (nth i pts)
          q (nth (rem (1+ i) n) pts)
          p (list (- (car p) (car b)) (- (cadr p) (cadr b)))
          q (list (- (car q) (car b)) (- (cadr q) (cadr b)))
          cr (- (* (car p) (cadr q)) (* (car q) (cadr p)))
          a (+ a cr)
          cx (+ cx (* (+ (car p) (car q)) cr))
          cy (+ cy (* (+ (cadr p) (cadr q)) cr))
          i (1+ i)))
  (if (equal a 0.0 1e-9)
    b
    (list (+ (car b) (/ cx (* 3.0 a)))
          (+ (cadr b) (/ cy (* 3.0 a))))))

(defun tf:inside (c pts / n i p q in)
  (setq n (length pts) i 0)
  (repeat n
    (setq p (nth i pts)
          q (nth (rem (1+ i) n) pts)
          i (1+ i))
    (if (and (not (eq (> (cadr p) (cadr c)) (> (cadr q) (cadr c))))
             (< (car c)
                (+ (car p)
                   (/ (* (- (cadr c) (cadr p)) (- (car q) (car p)))
                      (- (cadr q) (cadr p))))))
      (setq in (not in))))
  in)

;; distance from point C to segment P-Q
(defun tf:pseg (c p q / dx dy l2 u)
  (setq dx (- (car q) (car p))
        dy (- (cadr q) (cadr p))
        l2 (+ (* dx dx) (* dy dy)))
  (if (< l2 1e-12)
    (distance c p)
    (progn
      (setq u (/ (+ (* (- (car c) (car p)) dx) (* (- (cadr c) (cadr p)) dy)) l2)
            u (max 0.0 (min 1.0 u)))
      (distance c (list (+ (car p) (* u dx)) (+ (cadr p) (* u dy)))))))

;; distance from point C to the outline PTS
(defun tf:clear (c pts / n i d m)
  (setq n (length pts) i 0 m 1e99)
  (repeat n
    (setq d (tf:pseg c (nth i pts) (nth (rem (1+ i) n) pts))
          i (1+ i))
    (if (< d m) (setq m d)))
  m)

;; a point that is always inside the polygon: the centroid when it is inside,
;; otherwise the middle of the widest span on the line through the centroid
(defun tf:inner (pts / c y n i p q xs inside best w)
  (setq c (tf:centroid pts) y (cadr c) n (length pts) i 0)
  (repeat n
    (setq p (nth i pts)
          q (nth (rem (1+ i) n) pts)
          i (1+ i))
    (if (or (and (<= (cadr p) y) (> (cadr q) y))
            (and (<= (cadr q) y) (> (cadr p) y)))
      (setq xs (cons (+ (car p)
                        (/ (* (- y (cadr p)) (- (car q) (car p)))
                           (- (cadr q) (cadr p))))
                     xs))))
  (setq xs (tf:pick xs (vl-sort-i xs '<))
        w -1.0)
  (while (cdr xs)
    (if (and (<= (car xs) (car c)) (<= (car c) (cadr xs)))
      (setq inside T))
    (if (> (- (cadr xs) (car xs)) w)
      (setq w (- (cadr xs) (car xs))
            best (/ (+ (car xs) (cadr xs)) 2.0)))
    (setq xs (cddr xs)))
  (if (or inside (null best))
    c
    (list best y)))

;; points inside the polygon, the ones farthest from the outline first
(defun tf:samples (pts / bb k r c ix iy)
  (setq bb (tf:bb pts) k 7 ix 0)
  (repeat k
    (setq iy 0)
    (repeat k
      (setq c (list (+ (car bb) (* (/ (+ ix 0.5) k) (- (caddr bb) (car bb))))
                    (+ (cadr bb) (* (/ (+ iy 0.5) k) (- (cadddr bb) (cadr bb))))))
      (if (tf:inside c pts)
        (setq r (cons (cons (tf:clear c pts) c) r)))
      (setq iy (1+ iy)))
    (setq ix (1+ ix)))
  (mapcar 'cdr (vl-sort r '(lambda (a b) (> (car a) (car b))))))

;; outline of a polyline as a point list (arcs get extra points)
(defun tf:poly (e / n j r p q d)
  (setq n (fix (+ 0.5 (vlax-curve-getEndParam e))) j 0)
  (repeat n
    (setq p (vlax-curve-getPointAtParam e j)
          q (vlax-curve-getPointAtParam e (1+ j))
          d (- (vlax-curve-getDistAtParam e (1+ j))
               (vlax-curve-getDistAtParam e j))
          r (cons (tf:2d p) r))
    (if (> (- d (distance p q)) 1e-4)
      (foreach f '(0.25 0.5 0.75)
        (setq r (cons (tf:2d (vlax-curve-getPointAtParam e (+ j f))) r))))
    (setq j (1+ j)))
  (setq r (reverse r))
  (if (and (cdr r) (equal (car r) (last r) 1e-4))
    (setq r (reverse (cdr (reverse r)))))
  r)

;;; ===========================================================================
;;;  the overlap register: everything that a new label must keep clear of
;;;  (boundary lines, circles, texts) is stored in a grid of cells
;;; ===========================================================================

(defun tf:grid-init (cs)
  (setq *tf:grid* nil *tf:cs* cs *tf:org* nil))

(defun tf:cell (v o) (fix (/ (- v o) *tf:cs*)))

(defun tf:reg (q / bb item ix iy x2 y2 col cell)
  (setq bb (tf:bb q))
  (if (null *tf:org*) (setq *tf:org* (list (car bb) (cadr bb))))
  (setq item (cons bb q)
        ix (tf:cell (car bb) (car *tf:org*))
        x2 (tf:cell (caddr bb) (car *tf:org*))
        y2 (tf:cell (cadddr bb) (cadr *tf:org*)))
  (while (<= ix x2)
    (setq iy (tf:cell (cadr bb) (cadr *tf:org*))
          col (assoc ix *tf:grid*))
    (while (<= iy y2)
      (setq cell (if col (assoc iy (cdr col)) nil))
      (setq col
        (cond
          ((null col) (list ix (list iy item)))
          (cell (cons ix (subst (cons iy (cons item (cdr cell))) cell (cdr col))))
          (T (cons ix (cons (list iy item) (cdr col))))))
      (setq iy (1+ iy)))
    (if (assoc ix *tf:grid*)
      (setq *tf:grid* (subst col (assoc ix *tf:grid*) *tf:grid*))
      (setq *tf:grid* (cons col *tf:grid*)))
    (setq ix (1+ ix))))

;; number of registered things that Q touches (stops at the first when STOP)
(defun tf:hits (q stop / bb n ix iy x2 y1 y2 col b)
  (setq n 0)
  (if *tf:org*
    (progn
      (setq bb (tf:bb q)
            ix (tf:cell (car bb) (car *tf:org*))
            x2 (tf:cell (caddr bb) (car *tf:org*))
            y1 (tf:cell (cadr bb) (cadr *tf:org*))
            y2 (tf:cell (cadddr bb) (cadr *tf:org*)))
      (while (and (<= ix x2) (not (and stop (> n 0))))
        (if (setq col (assoc ix *tf:grid*))
          (progn
            (setq iy y1)
            (while (and (<= iy y2) (not (and stop (> n 0))))
              (foreach it (cdr (assoc iy (cdr col)))
                (setq b (car it))
                (if (and (not (and stop (> n 0)))
                         (<= (car b) (caddr bb))
                         (>= (caddr b) (car bb))
                         (<= (cadr b) (cadddr bb))
                         (>= (cadddr b) (cadr bb))
                         (tf:hit q (cdr it)))
                  (setq n (1+ n))))
              (setq iy (1+ iy)))))
        (setq ix (1+ ix)))))
  n)

(defun tf:free (q) (= (tf:hits q T) 0))

;;; --- sides of the selected polylines ----------------------------------------
;;; each side: (p q length midpoint ename index); a side shared by two
;;; parcels is taken once

(defun tf:segs (ss / i e n j p q d1 d2 d k keys r pm)
  (setq i 0)
  (repeat (sslength ss)
    (setq e (ssname ss i)
          i (1+ i)
          n (fix (+ 0.5 (vlax-curve-getEndParam e)))
          j 0)
    (repeat n
      (setq d1 (vlax-curve-getDistAtParam e j)
            d2 (vlax-curve-getDistAtParam e (1+ j))
            d (- d2 d1))
      (if (> d 0.005)
        (progn
          (setq pm (vlax-curve-getPointAtDist e (/ (+ d1 d2) 2.0))
                k (tf:key pm 2))
          (if (not (member k keys))
            (setq keys (cons k keys)
                  p (vlax-curve-getPointAtParam e j)
                  q (vlax-curve-getPointAtParam e (1+ j))
                  r (cons (list (tf:2d p) (tf:2d q) d (tf:2d pm) e j) r)))))
      (setq j (1+ j))))
  (reverse r))

(defun tf:segbb (segs / pts)
  (foreach s segs
    (setq pts (cons (car s) (cons (cadr s) (cons (cadddr s) pts)))))
  (tf:bb pts))

(defun tf:arc-p (s) (> (- (caddr s) (distance (car s) (cadr s))) 1e-4))

(defun tf:reg-segs (segs / p q d e j k m a b)
  (foreach s segs
    (setq p (car s) q (cadr s) d (caddr s) e (nth 4 s) j (nth 5 s)
          k (max 1 (fix (+ 0.999 (/ d *tf:cs*))))
          m 0
          a p)
    (if (tf:arc-p s)
      (progn
        (setq k (max k 6))
        (repeat k
          (setq m (1+ m)
                b (tf:2d (vlax-curve-getPointAtParam e (+ j (/ (float m) k)))))
          (tf:reg (list a b))
          (setq a b)))
      (repeat k
        (setq m (1+ m)
              b (list (+ (car p) (* (/ (float m) k) (- (car q) (car p))))
                      (+ (cadr p) (* (/ (float m) k) (- (cadr q) (cadr p))))))
        (tf:reg (list a b))
        (setq a b)))))

;; T when the layer is frozen or switched off
(defun tf:hidden (name / l)
  (setq l (tblsearch "LAYER" name))
  (or (null l)
      (= 1 (logand 1 (cdr (assoc 70 l))))
      (< (cdr (assoc 62 l)) 0)))

;; register the texts that are already in the drawing inside box BB
(defun tf:reg-texts (bb / ss i e d p o a b hmin lays l)
  (setq hmin (tf:mm 0.6))
  (if (setq ss (ssget "_X" '((0 . "TEXT,MTEXT") (410 . "Model"))))
    (progn
      (setq i 0)
      (repeat (sslength ss)
        (setq e (ssname ss i)
              i (1+ i)
              d (entget e)
              p (cdr (assoc 10 d))
              l (cdr (assoc 8 d)))
        (if (null (assoc l lays))
          (setq lays (cons (cons l (tf:hidden l)) lays)))
        (if (and (not (cdr (assoc l lays)))
                 (>= (cdr (assoc 40 d)) hmin)
                 (>= (car p) (car bb))
                 (<= (car p) (caddr bb))
                 (>= (cadr p) (cadr bb))
                 (<= (cadr p) (cadddr bb)))
          (progn
            (setq o (vlax-ename->vla-object e))
            (if (not (vl-catch-all-error-p
                       (vl-catch-all-apply 'vla-GetBoundingBox (list o 'a 'b))))
              (progn
                (setq a (vlax-safearray->list a)
                      b (vlax-safearray->list b))
                (tf:reg (tf:rect (car a) (cadr a) (car b) (cadr b)))))))))))

;; register the point circles that are already in the drawing
(defun tf:reg-circles (bb / ss i d c r)
  (if (setq ss (ssget "_X" (list '(0 . "CIRCLE") (cons 8 (tf:lay "PT")) '(410 . "Model"))))
    (progn
      (setq i 0)
      (repeat (sslength ss)
        (setq d (entget (ssname ss i))
              i (1+ i)
              c (cdr (assoc 10 d))
              r (cdr (assoc 40 d)))
        (if (and (>= (car c) (car bb)) (<= (car c) (caddr bb))
                 (>= (cadr c) (cadr bb)) (<= (cadr c) (cadddr bb)))
          (tf:reg (tf:rect (- (car c) r) (- (cadr c) r) (+ (car c) r) (+ (cadr c) r))))))))

;; build the register for labelling
(defun tf:obst (segs / bb m)
  (princ "\nReading the drawing ...")
  (tf:grid-init (tf:mm 8.0))
  (tf:reg-segs segs)
  (setq bb (tf:segbb segs)
        m (tf:mm 20.0)
        bb (list (- (car bb) m) (- (cadr bb) m) (+ (caddr bb) m) (+ (cadddr bb) m)))
  (if (> (tf:get "OBST_TEXT") 0.5) (tf:reg-texts bb))
  (tf:reg-circles bb))

;;; ===========================================================================
;;;  TFSET / TFLAY / TFHELP / TFDATA / TFCLEAR
;;; ===========================================================================

(defun c:TFSET (/ v)
  (foreach s *tf:setlist*
    (initget 4)
    (setq v (getreal (strcat "\n" (cadr s) " <" (rtos (tf:get (car s)) 2 2) ">: ")))
    (if (and v (or (/= (car s) "SCALE") (> v 0.0)))
      (tf:put (car s) v)))
  (princ "\nSettings saved in this drawing.")
  (princ))

(defun c:TFLAY ()
  (foreach l *tf:layers* (tf:lay (car l)))
  (tf:style)
  (princ "\nThe finishing layers are ready.")
  (princ))

(defun c:TFHELP ()
  (princ "\n--- TAFNISH 2 : finishing of settlement block sheets ---")
  (princ "\n TF        ONE COMMAND, no questions: select the parcels, all is done")
  (princ "\n TFALL     the same, but asks how to number parcels and points")
  (princ "\n TFDATA    sheet data (governorate, town, block name and number ...)")
  (princ "\n TFFRAME   automatic frame + grid + north arrow + sheet texts")
  (princ "\n TFPARCEL  parcel numbers + areas")
  (princ "\n TFDIST    side lengths")
  (princ "\n TFPTS     corner point circles + numbers")
  (princ "\n TFADJ     name of a neighbouring block")
  (princ "\n TFROAD    road label")
  (princ "\n TFCTABLE  coordinates table + CSV")
  (princ "\n TFATABLE  areas table + CSV")
  (princ "\n TFCLEAR   erase what TAFNISH has drawn")
  (princ "\n TFSET     settings      TFLAY  create the layers")
  (princ))

(defun tf:ask-data (/ v cur)
  (princ "\nSheet data (Enter keeps the value shown):")
  (foreach d *tf:datalist*
    (setq cur (tf:dget (car d))
          v (getstring T (strcat "\n" (cadr d) " <" cur ">: ")))
    (if (/= v "")
      (vlax-ldata-put "TAFNISH" (strcat "D_" (car d)) v))))

(defun c:TFDATA ()
  (tf:ask-data)
  (princ "\nSheet data saved in this drawing. Run TFFRAME to redraw the frame texts.")
  (princ))

(defun c:TFCLEAR (/ k n)
  (tf:begin)
  (initget "Dimensions Points parcelNumbers Frame Marks Tables All")
  (setq k (getkword "\nErase [Dimensions/Points/parcelNumbers/Frame/Marks/Tables/All] <Marks>: "))
  (setq n (tf:erase
            (cond
              ((= k "Dimensions") "G-DIST")
              ((= k "Points") "G-PTNO*,N:*")
              ((= k "parcelNumbers") "G-PNO:*,G-AREA:*")
              ((= k "Frame") "G-FRAME")
              ((= k "Tables") "T-TABLE")
              ((= k "All") "G-*,N:*,A-*,T-*")
              (T "G-FLAG"))))
  (princ (strcat "\n" (itoa n) " object(s) erased."))
  (tf:end))

;;; ===========================================================================
;;;  parcels : numbers and areas
;;; ===========================================================================

;; closed polylines of the selection, doubles removed:
;; each item (ename outline area centroid)
(defun tf:plist (ss / i e pts a c k keys r)
  (setq i 0)
  (repeat (sslength ss)
    (setq e (ssname ss i)
          i (1+ i))
    (if (or (vlax-curve-isClosed e)
            (equal (vlax-curve-getStartPoint e) (vlax-curve-getEndPoint e) 1e-3))
      (progn
        (setq pts (tf:poly e))
        (if (> (length pts) 2)
          (progn
            (setq a (vlax-curve-getArea e)
                  c (tf:centroid pts)
                  k (strcat (tf:key c 1) "," (rtos a 2 0)))
            (if (not (member k keys))
              (setq keys (cons k keys)
                    r (cons (list e pts a c) r))))))))
  (reverse r))

(defun tf:pno-of (e / k)
  (setq k (tf:xdget e))
  (if (and k (wcmatch k "P:*")) (substr k 3)))

;; numbered parcels in the drawing: list of (no area), sorted by number
(defun tf:parcels-read (/ ss i e no r)
  (if (setq ss (ssget "_X" '((0 . "LWPOLYLINE") (-3 ("TAFNISH")))))
    (progn
      (setq i 0)
      (repeat (sslength ss)
        (setq e (ssname ss i)
              i (1+ i))
        (if (setq no (tf:pno-of e))
          (setq r (cons (list no (vlax-curve-getArea e)) r))))))
  (tf:pick r (vl-sort-i r '(lambda (a b) (< (atoi (car a)) (atoi (car b)))))))

(defun tf:next-pno (/ m)
  (setq m 0)
  (foreach p (tf:parcels-read) (setq m (max m (atoi (car p)))))
  (1+ m))

;; the parcels in numbering order: rows from north to south, inside a row
;; from west to east
(defun tf:order (pl / band ymax)
  (setq band (* 1.2 (sqrt (/ (apply '+ (mapcar 'caddr pl)) (length pl))))
        ymax (apply 'max (mapcar '(lambda (x) (cadr (cadddr x))) pl)))
  (tf:pick pl
    (vl-sort-i pl
      '(lambda (a b / ra rb)
         (setq ra (fix (/ (- ymax (cadr (cadddr a))) band))
               rb (fix (/ (- ymax (cadr (cadddr b))) band)))
         (if (= ra rb)
           (< (car (cadddr a)) (car (cadddr b)))
           (< ra rb))))))

;; numbers from the texts that are already written inside the parcels
;; (texts on the parcel number layer); the old text is replaced
(defun tf:texts-in (pl / ss i e d s a b c best used nl)
  (if (setq ss (ssget "_X" (list '(0 . "TEXT,MTEXT") (cons 8 (tf:lay "PNO")) '(410 . "Model"))))
    (progn
      (setq i 0)
      (repeat (sslength ss)
        (setq e (ssname ss i)
              i (1+ i)
              d (entget e)
              s (cdr (assoc 1 d))
              best nil)
        (if (and (null (tf:xdget e))
                 (/= s "")
                 (not (wcmatch s "*`\\*,*{*"))
                 (not (vl-catch-all-error-p
                        (vl-catch-all-apply 'vla-GetBoundingBox
                          (list (vlax-ename->vla-object e) 'a 'b)))))
          (progn
            (setq a (vlax-safearray->list a)
                  b (vlax-safearray->list b)
                  c (list (/ (+ (car a) (car b)) 2.0) (/ (+ (cadr a) (cadr b)) 2.0)))
            (foreach it pl
              (if (and (tf:inside c (cadr it))
                       (or (null best) (< (caddr it) (caddr best))))
                (setq best it)))
            (if (and best (not (assoc (car best) used)))
              (progn
                (setq used (cons (cons (car best) e) used)
                      nl (cons (cons best s) nl))
                (entdel e))))))))
  (reverse nl))

;; ask how to number the parcels; returns a list of (item . number)
;; (the command TF does not ask: it keeps existing numbers and gives the
;; parcels without a number the next free ones, else Auto from 1)
(defun tf:number-parcels (pl / mode any nl n new start no go sel it e)
  (foreach it pl (if (tf:pno-of (car it)) (setq any T)))
  (if (not *tf:quiet*)
    (progn
      (initget "Auto Text Pick Keep")
      (setq mode (getkword
                   (strcat "\nParcel numbers [Auto order/Text already inside parcels/Pick one by one/Keep existing] <"
                           (if any "Keep" "Auto") ">: ")))))
  (if (null mode) (setq mode (if any "Keep" "Auto")))
  (cond
    ((= mode "Keep")
     ;; parcels added since the last run continue after the highest number
     (setq n (tf:next-pno) new 0)
     (foreach it (tf:order pl)
       (if (setq no (tf:pno-of (car it)))
         (setq nl (cons (cons it no) nl))
         (setq nl (cons (cons it (itoa n)) nl)
               n (1+ n)
               new (1+ new))))
     (if (> new 0)
       (princ (strcat "\n" (itoa new) " parcel(s) had no number and were numbered "
                      (itoa (- n new)) " to " (itoa (1- n)) ".")))
     (setq nl (reverse nl)))
    ((= mode "Auto")
     (if (not *tf:quiet*)
       (progn
         (initget 6)
         (setq start (getint "\nFirst parcel number <1>: "))))
     (if (null start) (setq start 1))
     (setq n start)
     (foreach it (tf:order pl)
       (setq nl (cons (cons it (itoa n)) nl)
             n (1+ n)))
     (setq nl (reverse nl)))
    ((= mode "Text")
     (setq nl (tf:texts-in pl))
     (princ (strcat "\n" (itoa (length nl)) " of " (itoa (length pl))
                    " parcel(s) took their number from a text inside them.")))
    (T
     (setq n (tf:next-pno) go T)
     (while go
       (setvar "ERRNO" 0)
       (initget "Number")
       (setq sel (entsel (strcat "\nPick boundary of parcel " (itoa n)
                                 " or [Number] (Enter = finish): ")))
       (cond
         ((= sel "Number")
          (initget 6)
          (if (setq e (getint (strcat "\nNext parcel number <" (itoa n) ">: ")))
            (setq n e)))
         ((null sel)
          (if (= (getvar "ERRNO") 7)
            (princ "\nNothing picked, try again.")
            (setq go nil)))
         (T
          (setq e (car sel)
                it (vl-some '(lambda (x) (if (eq (car x) e) x)) pl))
          (if it
            (progn
              (setq nl (cons (cons it (itoa n)) nl)
                    n (1+ n))
              (redraw e 3))
            (princ "\nThat is not one of the selected closed parcels.")))))
     (foreach x nl (redraw (car (car x)) 4))
     (setq nl (reverse nl))))
  nl)

;; write the numbers on the polylines and remove their old labels
(defun tf:store-pnos (nl / e ed hs)
  (foreach x nl
    (setq e (car (car x))
          ed (entget e)
          hs (cons (cdr (assoc 5 ed)) hs))
    (entmod (append ed (list (tf:xd (strcat "P:" (cdr x)))))))
  (tf:erase-owned hs))

;; place the number and the area of one parcel; 1 = clear place found
(defun tf:place-parcel (it no / pts astr hn0 ha0 on han c0 cands hn ha w hh bx done bad c dy)
  (setq pts (cadr it)
        astr (rtos (caddr it) 2 (fix (tf:get "DEC_AREA")))
        hn0 (tf:h "H_PNO")
        ha0 (tf:h "H_AREA")
        on (> (tf:get "AREA_ON") 0.5)
        han (cdr (assoc 5 (entget (car it))))
        c0 (tf:inner pts)
        cands (list c0))
  (foreach hf '(1.0 0.83 0.67)
    (if (not done)
      (progn
        (setq hn (* hf hn0)
              ha (* hf ha0)
              w (+ (if on (max (tf:tw no hn) (tf:tw astr ha)) (tf:tw no hn)) (* 0.3 hn))
              hh (if on (+ (* 1.3 hn) (* 1.4 ha)) (* 1.3 hn)))
        (foreach c cands
          (if (not done)
            (progn
              (setq bx (tf:box c 0.0 w hh))
              (if (tf:free bx) (setq done (list c hn ha bx))))))
        ;; no room at the middle: look for other places inside the parcel
        (if (and (not done) (null (cdr cands)))
          (progn
            (setq cands (tf:head (tf:samples pts) 14))
            (if (null cands) (setq cands (list c0)))
            (foreach c cands
              (if (not done)
                (progn
                  (setq bx (tf:box c 0.0 w hh))
                  (if (tf:free bx) (setq done (list c hn ha bx)))))))))))
  (if (not done)
    (setq c (car cands)
          done (list c hn ha (tf:box c 0.0 w hh))
          bad T))
  (setq c (car done)
        hn (cadr done)
        ha (caddr done))
  (if on
    (progn
      (setq dy (* 0.5 (+ hn (* 1.4 ha))))
      (tf:text (list (car c) (- (+ (cadr c) dy) (* 0.5 hn))) hn no 0.0
               (tf:lay "PNO") 1 (tf:col "PNO") (strcat "G-PNO:" han))
      (tf:text (list (car c) (+ (- (cadr c) dy) (* 0.5 ha))) ha astr 0.0
               (tf:lay "AREA") 1 (tf:col "AREA") (strcat "G-AREA:" han)))
    (tf:text c hn no 0.0 (tf:lay "PNO") 1 (tf:col "PNO") (strcat "G-PNO:" han)))
  (tf:reg (cadddr done))
  (if bad (tf:flag c))
  (if bad 0 1))

(defun tf:label-parcels (nl / n)
  (princ "\nParcel numbers and areas ...")
  (setq n 0)
  (foreach x nl
    (tf:place-parcel (car x) (cdr x))
    (setq n (1+ n)))
  (princ (strcat " " (itoa n) " parcel(s) labelled.")))

(defun c:TFPARCEL (/ ss pl nl)
  (tf:begin)
  (princ "\nSelect the parcels (closed polylines): ")
  (if (setq ss (ssget '((0 . "LWPOLYLINE"))))
    (if (setq pl (tf:plist ss))
      (if (setq nl (tf:number-parcels pl))
        (progn
          (tf:store-pnos nl)
          (tf:obst (tf:segs ss))
          (tf:label-parcels nl)
          (tf:report))
        (princ "\nNo parcel was numbered."))
      (princ "\nNo closed polylines in the selection.")))
  (tf:end))

;;; ===========================================================================
;;;  side lengths
;;; ===========================================================================

;; erase the lengths written before along the sides SEGS only; the lengths
;; of the parcels that are not selected stay. A length sits at most 5 text
;; heights from its side. Returns the number erased.
(defun tf:erase-dists (segs / ss i e d c r n)
  (setq n 0)
  (tf:grid-init (tf:mm 8.0))
  (tf:reg-segs segs)
  (if (setq ss (ssget "_X" '((0 . "TEXT") (-3 ("TAFNISH")))))
    (progn
      (setq i 0)
      (repeat (sslength ss)
        (setq e (ssname ss i)
              i (1+ i))
        (if (= (tf:xdget e) "G-DIST")
          (progn
            (setq d (entget e)
                  c (cdr (assoc 11 d))
                  r (* 5.1 (cdr (assoc 40 d))))
            (if (not (tf:free (tf:rect (- (car c) r) (- (cadr c) r)
                                       (+ (car c) r) (+ (cadr c) r))))
              (progn (entdel e) (setq n (1+ n)))))))))
  n)

;; place the length of one side; 1 = clear place found
(defun tf:place-dist (s h0 dec lay col / p q d pm a str h w sl c bx done best k)
  (setq p (car s)
        q (cadr s)
        d (caddr s)
        pm (cadddr s)
        a (tf:readable (angle p q))
        str (rtos d 2 dec))
  (foreach hf '(1.0 0.85 0.75 0.65 0.55)
    (if (not done)
      (progn
        (setq h (* hf h0)
              w (tf:tw str h)
              sl (if (tf:arc-p s) 0.0 (max 0.0 (- d w))))
        ;; next to the line first, then farther away; middle of the side first,
        ;; then slid along it; both sides of the line
        (foreach off '(0.9 2.2 3.5 5.0)
          (foreach f '(0.0 0.25 -0.25 0.45 -0.45)
            (if (or (= f 0.0) (> sl 1e-6))
              (foreach sd '(1.0 -1.0)
                (if (not done)
                  (progn
                    (setq c (polar (polar pm a (* f sl)) (+ a (/ pi 2.0)) (* sd off h))
                          bx (tf:box c a (+ w (* 0.2 h)) (* 1.2 h)))
                    (if (tf:free bx) (setq done (list c h bx)))
                    (if (and (= f 0.0) (= sd 1.0) (= off 0.9))
                      (setq best (list c h bx))))))))))))
  (setq k (if done done best))
  (tf:text (car k) (cadr k) str a lay 1 col "G-DIST")
  (tf:reg (caddr k))
  (if (not done) (tf:flag (car k)))
  (if done 1 0))

(defun tf:label-dists (segs / h dec lay col mn n)
  (princ "\nSide lengths ...")
  (setq h (tf:h "H_DIST")
        dec (fix (tf:get "DEC_DIST"))
        lay (tf:lay "DIST")
        col (tf:col "DIST")
        mn (tf:get "MIN_DIST")
        n 0)
  ;; the shortest sides first: they have the fewest free places
  (foreach s (vl-sort segs '(lambda (a b) (< (caddr a) (caddr b))))
    (if (>= (caddr s) mn)
      (progn
        (tf:place-dist s h dec lay col)
        (setq n (1+ n)))))
  (princ (strcat " " (itoa n) " length(s) written.")))

(defun c:TFDIST (/ ss segs)
  (tf:begin)
  (princ "\nSelect parcel boundaries (polylines): ")
  (if (setq ss (ssget '((0 . "LWPOLYLINE"))))
    (progn
      (setq segs (tf:segs ss))
      (if (> (tf:erase-dists segs) 0)
        (princ "\nThe lengths written before on these sides were replaced."))
      (tf:obst segs)
      (tf:label-dists segs)
      (tf:report)))
  (tf:end))

;;; ===========================================================================
;;;  corner points
;;; ===========================================================================

;; numbered points already in the drawing: list of (no x y), sorted by number
(defun tf:points-read (/ ss i e k c r)
  (if (setq ss (ssget "_X" '((0 . "CIRCLE") (-3 ("TAFNISH")))))
    (progn
      (setq i 0)
      (repeat (sslength ss)
        (setq e (ssname ss i)
              i (1+ i)
              k (tf:xdget e))
        (if (and k (wcmatch k "N:*"))
          (setq c (cdr (assoc 10 (entget e)))
                r (cons (list (substr k 3) (car c) (cadr c)) r))))))
  (tf:pick r (vl-sort-i r '(lambda (a b) (< (atoi (car a)) (atoi (car b)))))))

;; survey points (block references with a point number attribute): (x y no)
(defun tf:survey (/ ss i e a d no p r)
  (if (setq ss (ssget "_X" '((0 . "INSERT") (66 . 1) (410 . "Model"))))
    (progn
      (setq i 0)
      (repeat (sslength ss)
        (setq e (ssname ss i)
              i (1+ i)
              p (cdr (assoc 10 (entget e)))
              no nil
              a (entnext e))
        (while (and a (= (cdr (assoc 0 (setq d (entget a)))) "ATTRIB"))
          (if (= (strcase (cdr (assoc 2 d))) *tf:survey-tag*)
            (setq no (cdr (assoc 1 d))))
          (setq a (entnext a)))
        (if (and no (/= no ""))
          (setq r (cons (list (car p) (cadr p) no) r))))))
  r)

;; decide the numbers of the corner points of the selection.
;; returns (new . old): two lists of (point number)
;; (the command TF does not ask: survey numbers when found, north to south)
(defun tf:number-points (ss / old keys k all i ord n mx sv hit new mode)
  (setq mx 0)
  (foreach q (tf:points-read)
    (setq keys (cons (tf:key (cdr q) 2) keys)
          old (cons (list (cdr q) (car q)) old)
          mx (max mx (atoi (car q)))))
  (setq i 0)
  (repeat (sslength ss)
    (foreach p (tf:poly-verts (ssname ss i))
      (setq k (tf:key p 2))
      (if (not (member k keys))
        (setq keys (cons k keys)
              all (cons p all))))
    (setq i (1+ i)))
  (setq all (reverse all))
  (if all
    (progn
      (princ (strcat "\n" (itoa (length all)) " corner point(s) without a number."))
      (setq sv (tf:survey))
      (if (and sv (not *tf:quiet*))
        (progn
          (initget "Survey Sequential")
          (setq mode (getkword "\nPoint numbers [Survey point numbers/Sequential] <Survey>: "))
          (if (= mode "Sequential") (setq sv nil))))
      (if (not *tf:quiet*)
        (progn
          (initget "S N")
          (setq ord (getkword "\nOrder of the new numbers [S = as selected / N = north to south] <N>: "))))
      (if (/= ord "S")
        (setq all
          (tf:pick all
            (vl-sort-i all
              '(lambda (a b)
                 (if (equal (cadr a) (cadr b) 0.005)
                   (< (car a) (car b))
                   (> (cadr a) (cadr b))))))))
      ;; survey numbers first, so the sequential ones continue after them
      (if sv
        (setq all
          (mapcar
            '(lambda (p)
               (setq hit (vl-some
                           '(lambda (s)
                              (if (and (< (abs (- (car s) (car p))) 0.03)
                                       (< (abs (- (cadr s) (cadr p))) 0.03))
                                (caddr s)))
                           sv))
               (if hit (setq mx (max mx (atoi hit))))
               (list p hit))
            all))
        (setq all (mapcar '(lambda (p) (list p nil)) all)))
      (setq n (1+ mx))
      (if (and (not *tf:quiet*)
               (vl-some '(lambda (x) (null (cadr x))) all))
        (progn
          (initget 6)
          (if (setq k (getint (strcat "\nFirst new point number <" (itoa n) ">: ")))
            (setq n k))))
      (foreach x all
        (if (cadr x)
          (setq new (cons x new))
          (setq new (cons (list (car x) (itoa n)) new)
                n (1+ n))))
      (setq new (reverse new))))
  (cons new (reverse old)))

;; vertices of a polyline as list of (x y)
(defun tf:poly-verts (e / r)
  (foreach d (entget e)
    (if (= (car d) 10)
      (setq r (cons (list (cadr d) (caddr d)) r))))
  (reverse r))

;; place one point number; 1 = clear place found
(defun tf:place-pt (p str r h0 lay col / h w g d0 c bx done best k)
  (foreach hf '(1.0 0.85 0.75 0.65)
    (if (not done)
      (progn
        (setq h (* hf h0)
              w (tf:tw str h)
              g (* 0.3 h))
        (foreach rf '(1.0 2.5 4.5 7.0)
          (foreach s '((1 1) (-1 1) (1 -1) (-1 -1) (1 0) (-1 0) (0 1) (0 -1))
            (if (not done)
              (progn
                (setq d0 (* rf (+ g (if (and (/= (car s) 0) (/= (cadr s) 0)) (* 0.85 r) r)))
                      c (list (+ (car p) (* (car s) (+ d0 (* 0.5 w))))
                              (+ (cadr p) (* (cadr s) (+ d0 (* 0.5 h)))))
                      bx (tf:box c 0.0 (+ w (* 0.15 h)) (* 1.15 h)))
                (if (tf:free bx) (setq done (list c h bx)))
                (if (null best) (setq best (list c h bx))))))))))
  (setq k (if done done best))
  (tf:text (car k) (cadr k) str 0.0 lay 1 col (strcat "G-PTNO:" str))
  (tf:reg (caddr k))
  (if (not done) (tf:flag (car k)))
  (if done 1 0))

;; draw the circles of LST = list of (point number), then their numbers
(defun tf:make-points (lst / r h lay1 lay2 col1 col2 p)
  (princ "\nPoint numbers ...")
  (setq r (tf:h "R_PT")
        h (tf:h "H_PT")
        lay1 (tf:lay "PT")
        col1 (tf:col "PT")
        lay2 (tf:lay "PTNO")
        col2 (tf:col "PTNO"))
  ;; all circles first: a number must not sit on a neighbouring circle
  (foreach x lst
    (setq p (car x))
    (tf:circle p r lay1 col1 (strcat "N:" (cadr x)))
    (tf:reg (tf:rect (- (car p) r) (- (cadr p) r) (+ (car p) r) (+ (cadr p) r))))
  (foreach x lst
    (tf:place-pt (car x) (cadr x) r h lay2 col2))
  (princ (strcat " " (itoa (length lst)) " point(s) numbered.")))

(defun c:TFPTS (/ ss np)
  (tf:begin)
  (princ "\nSelect parcel boundaries (polylines): ")
  (if (setq ss (ssget '((0 . "LWPOLYLINE"))))
    (progn
      (setq np (tf:number-points ss))
      (if (car np)
        (progn
          (tf:obst (tf:segs ss))
          (tf:make-points (car np))
          (tf:report))
        (princ "\nAll corner points of the selection are already numbered."))))
  (tf:end))

;;; ===========================================================================
;;;  frame : sheet and scale chosen automatically
;;; ===========================================================================

;; the four data blocks in the corners of the frame must not cover the block.
;; U = drawing units per sheet millimetre
(defun tf:corners-free (x1 y1 x2 y2 u)
  (and (tf:free (tf:rect (- x2 (* 215.0 u)) (- y2 (* 72.0 u)) x2 y2))
       (tf:free (tf:rect x1 (- y2 (* 50.0 u)) (+ x1 (* 110.0 u)) y2))
       (tf:free (tf:rect (- x2 (* 205.0 u)) y1 x2 (+ y1 (* 145.0 u))))
       (tf:free (tf:rect x1 y1 (+ x1 (* 300.0 u)) (+ y1 (* 100.0 u))))))

;; try one sheet at one scale; returns (x1 y1 x2 y2 k name scale landscape)
(defun tf:try-sheet (bb s sh land / f k u w h band iw ih pad bw bh slx sly x1 y1 r)
  (setq w (if land (cadr sh) (caddr sh))
        h (if land (caddr sh) (cadr sh))
        f (/ s 1000.0)
        k (max 0.55 (min 1.0 (/ (cadr sh) 1189.0)))
        u (* k f)
        band (* 10.0 k)
        iw (* f (- w (* 2.0 (tf:get "PAPER_MM")) (* 2.0 band)))
        ih (* f (- h (* 2.0 (tf:get "PAPER_MM")) (* 2.0 band)))
        pad (* 12.0 f)
        bw (+ (- (caddr bb) (car bb)) (* 2.0 pad))
        bh (+ (- (cadddr bb) (cadr bb)) (* 2.0 pad)))
  (if (and (<= bw iw) (<= bh ih) (>= iw (* 540.0 u)) (>= ih (* 260.0 u)))
    (progn
      (setq slx (- iw bw)
            sly (- ih bh))
      ;; block in the middle first, then pushed to a side or a corner
      (foreach fr '((0.5 0.5) (0.5 1.0) (0.5 0.0) (0.0 0.5) (1.0 0.5)
                    (0.0 0.0) (1.0 1.0) (0.0 1.0) (1.0 0.0))
        (if (null r)
          (progn
            (setq x1 (- (car bb) pad (* (car fr) slx))
                  y1 (- (cadr bb) pad (* (cadr fr) sly)))
            (if (tf:corners-free x1 y1 (+ x1 iw) (+ y1 ih) u)
              (setq r (list x1 y1 (+ x1 iw) (+ y1 ih) k (car sh) s land))))))))
  r)

;; choose scale and sheet for the sides SEGS. FORCE = a scale or nil (auto)
(defun tf:frame-choose (segs force / bb r mx i s f pad bw bh iw ih x1 y1)
  (princ "\nChoosing the sheet ...")
  (setq bb (tf:segbb segs))
  (tf:grid-init (max 5.0 (/ (max (- (caddr bb) (car bb)) (- (cadddr bb) (cadr bb))) 50.0)))
  (tf:reg-segs segs)
  (setq mx (fix (tf:get "MAXSHEET")))
  ;; the largest scale that still fits, on the smallest sheet for that scale
  (foreach sc (if force (list force) *tf:scales*)
    (setq i 0)
    (foreach sh *tf:sheets*
      (if (<= i mx)
        (foreach land '(T nil)
          (if (null r) (setq r (tf:try-sheet bb sc sh land)))))
      (setq i (1+ i))))
  (if (null r)
    ;; nothing fits: a frame made to measure, sheet texts in strips above
    ;; and below the block
    (progn
      (setq s (if force force (last *tf:scales*))
            f (/ s 1000.0)
            pad (* 12.0 f)
            bw (+ (- (caddr bb) (car bb)) (* 2.0 pad))
            bh (+ (- (cadddr bb) (cadr bb)) (* 2.0 pad))
            iw (max bw (* 540.0 f))
            ih (+ bh (* 222.0 f))
            x1 (- (car bb) pad (* 0.5 (- iw bw)))
            y1 (- (cadr bb) pad (* 150.0 f))
            r (list x1 y1 (+ x1 iw) (+ y1 ih) 1.0 "made to measure" s T))))
  (tf:put "SCALE" (float (nth 6 r)))
  (tf:put "K" (nth 4 r))
  (princ (strcat " sheet " (nth 5 r)
                 (if (= (nth 5 r) "made to measure") "" (if (nth 7 r) " landscape" " portrait"))
                 ", scale 1:" (itoa (fix (nth 6 r)))
                 ", frame " (rtos (/ (- (caddr r) (car r)) (/ (nth 6 r) 1000.0)) 2 0)
                 " x " (rtos (/ (- (cadddr r) (cadr r)) (/ (nth 6 r) 1000.0)) 2 0) " mm."))
  r)

;; a text line of the sheet: literal parts and $KEY parts
(defun tf:fill (parts area count / s)
  (setq s "")
  (foreach p parts
    (setq s (strcat s
              (cond
                ((= p "$AREA") area)
                ((= p "$COUNT") count)
                ((= (substr p 1 1) "$") (tf:dget (substr p 2)))
                (T p)))))
  s)

(defun tf:grid-step (f / want best)
  (setq want (* 100.0 f))
  (foreach g '(10.0 20.0 25.0 50.0 100.0 200.0 250.0 500.0 1000.0 2000.0)
    (if (or (null best) (< (abs (- g want)) (abs (- best want))))
      (setq best g)))
  best)

;; grid value as two texts: thousands and the last three digits
(defun tf:grid-parts (v / n a b)
  (setq n (fix (+ v 0.5))
        a (itoa (/ n 1000))
        b (itoa (rem n 1000)))
  (while (< (strlen b) 3) (setq b (strcat "0" b)))
  (list a b))

(defun tf:grid-draw (x1 y1 x2 y2 u / step cs band h lay c1 c2 gx gy x y pr)
  (setq step (tf:grid-step (/ (tf:get "SCALE") 1000.0))
        cs (* 4.0 u)
        band (* 10.0 u)
        h (* 4.0 u)
        lay (tf:lay "GRID")
        c1 (tf:col "GRID")
        c2 (tf:col "GRIDT")
        gx (* step (fix (/ x1 step)))
        gy (* step (fix (/ y1 step))))
  (while (< gx (+ x1 1e-6)) (setq gx (+ gx step)))
  (while (< gy (+ y1 1e-6)) (setq gy (+ gy step)))
  ;; eastings: ticks and coordinates on the top and bottom bands
  (setq x gx)
  (while (< x (- x2 1e-6))
    (setq pr (tf:grid-parts x))
    (tf:line (list x y2) (list x (+ y2 band)) lay c2 "G-FRAME")
    (tf:line (list x y1) (list x (- y1 band)) lay c2 "G-FRAME")
    (tf:text (list (+ x (* 0.15 h)) (- (+ y2 band) (* 0.3 u))) h (car pr) (* 1.5 pi) lay 0 c2 "G-FRAME")
    (tf:text (list (- x (* 1.12 h)) (- (+ y2 band) (* 0.3 u))) h (cadr pr) (* 1.5 pi) lay 0 c2 "G-FRAME")
    (tf:text (list (+ x (* 0.15 h)) (- y1 (* 0.3 u))) h (car pr) (* 1.5 pi) lay 0 c2 "G-FRAME")
    (tf:text (list (- x (* 1.12 h)) (- y1 (* 0.3 u))) h (cadr pr) (* 1.5 pi) lay 0 c2 "G-FRAME")
    (setq x (+ x step)))
  ;; northings: ticks and coordinates on the left and right bands
  (setq y gy)
  (while (< y (- y2 1e-6))
    (setq pr (tf:grid-parts y))
    (tf:line (list x1 y) (list (- x1 band) y) lay c2 "G-FRAME")
    (tf:line (list x2 y) (list (+ x2 band) y) lay c2 "G-FRAME")
    (tf:text (list (+ (- x1 band) (* 0.3 u)) (+ y (* 0.15 h))) h (car pr) 0.0 lay 0 c2 "G-FRAME")
    (tf:text (list (+ (- x1 band) (* 0.3 u)) (- y (* 1.12 h))) h (cadr pr) 0.0 lay 0 c2 "G-FRAME")
    (tf:text (list (+ x2 (* 0.3 u)) (+ y (* 0.15 h))) h (car pr) 0.0 lay 0 c2 "G-FRAME")
    (tf:text (list (+ x2 (* 0.3 u)) (- y (* 1.12 h))) h (cadr pr) 0.0 lay 0 c2 "G-FRAME")
    (setq y (+ y step)))
  ;; crosses at the grid intersections inside the frame
  (setq x gx)
  (while (< x (- x2 1e-6))
    (setq y gy)
    (while (< y (- y2 1e-6))
      (if (and (> (- x x1) cs) (> (- x2 x) cs) (> (- y y1) cs) (> (- y2 y) cs))
        (progn
          (tf:line (list (- x cs) y) (list (+ x cs) y) lay c1 "G-FRAME")
          (tf:line (list x (- y cs)) (list x (+ y cs)) lay c1 "G-FRAME")))
      (setq y (+ y step)))
    (setq x (+ x step))))

;; north arrow: X = axis, YT = top of the arrow, L = length
(defun tf:north (x yt l lay / y)
  (setq y (- yt l))
  (tf:line (list x y) (list x yt) lay nil "G-FRAME")
  (tf:line (list x yt) (list (- x (* 0.06 l)) (- yt (* 0.16 l))) lay nil "G-FRAME")
  (tf:line (list x yt) (list (+ x (* 0.06 l)) (- yt (* 0.16 l))) lay nil "G-FRAME")
  (tf:pline (list (list (- x (* 0.05 l)) (+ y (* 0.76 l)))
                  (list (+ x (* 0.05 l)) (+ y (* 0.76 l))))
            nil lay (* 0.01 l) "G-FRAME")
  (tf:text (list x (+ yt (* 0.04 l))) (* 0.09 l) *tf:w-north* 0.0 lay 3 nil "G-FRAME"))

;; first free place of a W x H box among the candidates (centre-x top-y)
(defun tf:spot (cands w h / r)
  (foreach c cands
    (if (and (null r)
             (tf:free (tf:rect (- (car c) (* 0.5 w)) (- (cadr c) h)
                               (+ (car c) (* 0.5 w)) (cadr c))))
      (setq r c)))
  (if r r (car cands)))

;; draw the frame R = (x1 y1 x2 y2 k name scale landscape)
(defun tf:frame-draw (r / x1 y1 x2 y2 u band lay pcs tot area count i y c l cx)
  (princ "\nDrawing the frame ...")
  (tf:erase "G-FRAME")
  (setq x1 (car r)
        y1 (cadr r)
        x2 (caddr r)
        y2 (cadddr r)
        u (* (nth 4 r) (/ (nth 6 r) 1000.0))
        band (* 10.0 u)
        lay (tf:lay "FRAME")
        cx (/ (+ x1 x2) 2.0))
  ;; inner and outer frame
  (tf:pline (tf:rect x1 y1 x2 y2) T lay 0.0 "G-FRAME")
  (tf:pline (tf:rect (- x1 band) (- y1 band) (+ x2 band) (+ y2 band)) T lay 0.0 "G-FRAME")
  (tf:grid-draw x1 y1 x2 y2 u)
  ;; block area and number of parcels from the numbered parcels
  (setq pcs (tf:parcels-read)
        tot 0.0)
  (foreach p pcs (setq tot (+ tot (cadr p))))
  (setq area (if pcs (rtos (/ tot 1000.0) 2 3) "")
        count (if pcs (itoa (length pcs)) ""))
  ;; top left: state and authority
  (setq i 0)
  (foreach s *tf:head*
    (tf:text (list (+ x1 (* 55.0 u)) (- y2 (* (+ 24.0 (* 17.0 i)) u))) (* 6.0 u) s 0.0 lay 3 nil "G-FRAME")
    (setq i (1+ i)))
  ;; top right: governorate, town, block name and number
  (setq i 0)
  (foreach s *tf:title*
    (tf:text (list (- x2 (* 5.0 u)) (- y2 (* (+ 20.0 (* 16.0 i)) u))) (* 8.0 u)
             (tf:fill s area count) 0.0 lay 2 nil "G-FRAME")
    (setq i (1+ i)))
  ;; bottom right: notes
  (setq i 0)
  (foreach s *tf:notes*
    (setq y (+ y1 (* (- 133.0 (* 11.8 i)) u)))
    (tf:text (list (- x2 (* (if (= i 0) 25.0 32.0) u)) y) (* 4.5 u)
             (tf:fill s area count) 0.0 lay 2 nil "G-FRAME")
    (setq i (1+ i)))
  ;; bottom left: signatures
  (tf:text (list (+ x1 (* 65.0 u)) (+ y1 (* 86.0 u))) (* 6.0 u) *tf:sign1* 0.0 lay 3 nil "G-FRAME")
  (tf:text (list (+ x1 (* 65.0 u)) (+ y1 (* 70.0 u))) (* 6.0 u) (tf:dget "CHAIR") 0.0 lay 3 nil "G-FRAME")
  (tf:text (list (+ x1 (* 235.0 u)) (+ y1 (* 86.0 u))) (* 6.0 u) *tf:sign2* 0.0 lay 3 nil "G-FRAME")
  ;; scale: bottom middle, or the first free place
  (setq c (tf:spot (list (list cx (+ y1 (* 24.0 u)))
                         (list (+ x1 (* 365.0 u)) (+ y1 (* 24.0 u)))
                         (list (- x2 (* 270.0 u)) (+ y1 (* 24.0 u)))
                         (list cx (- y2 (* 8.0 u))))
                   (* 110.0 u) (* 14.0 u)))
  (tf:text (list (car c) (- (cadr c) (* 10.0 u))) (* 6.0 u)
           (strcat *tf:w-scale* "1:" (itoa (fix (nth 6 r)))) 0.0 lay 3 nil "G-FRAME")
  ;; north arrow: under the title, or the first free place
  (setq l (* 70.0 u)
        c (tf:spot (list (list (- x2 (* 60.0 u)) (- y2 (* 92.0 u)))
                         (list (- x2 (* 240.0 u)) (- y2 (* 16.0 u)))
                         (list cx (- y2 (* 16.0 u)))
                         (list (+ x1 (* 135.0 u)) (- y2 (* 16.0 u)))
                         (list (- x2 (* 25.0 u)) (+ (/ (+ y1 y2) 2.0) (* 45.0 u))))
                   (* 26.0 u) (+ l (* 14.0 u))))
  (tf:north (car c) (- (cadr c) (* 12.0 u)) l lay))

(defun c:TFFRAME (/ ss segs sc r)
  (tf:begin)
  (princ "\nSelect the parcels / the block boundary (polylines): ")
  (if (setq ss (ssget '((0 . "LWPOLYLINE"))))
    (progn
      (setq segs (tf:segs ss))
      (initget 6 "Auto")
      (setq sc (getint "\nPlot scale 1: or [Auto] <Auto>: "))
      (if (= sc "Auto") (setq sc nil))
      (setq r (tf:frame-choose segs sc))
      (tf:frame-draw r)
      (princ "\nIf the scale changed, run TF again so the text sizes follow it.")))
  (tf:end))

;;; ===========================================================================
;;;  TFALL / TF : the whole sheet in one go
;;; ===========================================================================

;; erase what an earlier run drew for the selection only, so the labels of
;; the parcels that are not selected stay: the side lengths along SEGS, the
;; circles and numbers of the points on the selected corners, the check
;; marks around the selection, and the frame.
;; OLD = the numbered points of the drawing, list of (point number).
;; Returns the ones that were erased and must be drawn again.
(defun tf:erase-local (ss segs old / bb m keys i nos redo sx e k c)
  (setq bb (tf:segbb segs)
        m (tf:mm 10.0)
        bb (list (- (car bb) m) (- (cadr bb) m) (+ (caddr bb) m) (+ (cadddr bb) m))
        i 0)
  (repeat (sslength ss)
    (foreach p (tf:poly-verts (ssname ss i))
      (setq keys (cons (tf:key p 2) keys)))
    (setq i (1+ i)))
  (foreach x old
    (if (member (tf:key (car x) 2) keys)
      (setq redo (cons x redo)
            nos (cons (cadr x) nos))))
  (tf:erase-dists segs)
  (if (setq sx (ssget "_X" '((-3 ("TAFNISH")))))
    (progn
      (setq i 0)
      (repeat (sslength sx)
        (setq e (ssname sx i)
              i (1+ i)
              k (tf:xdget e))
        (cond
          ((null k))
          ((= k "G-FRAME") (entdel e))
          ((wcmatch k "N:*")
           (if (member (substr k 3) nos) (entdel e)))
          ((wcmatch k "G-PTNO:*")
           (if (member (substr k 8) nos) (entdel e)))
          ;; check marks, and point numbers of older drawings that do not
          ;; say which point they belong to
          ((member k '("G-PTNO" "G-FLAG"))
           (setq c (cdr (assoc (if (= k "G-FLAG") 10 11) (entget e))))
           (if (and (>= (car c) (car bb)) (<= (car c) (caddr bb))
                    (>= (cadr c) (cadr bb)) (<= (cadr c) (cadddr bb)))
             (entdel e)))))))
  (reverse redo))

(defun c:TFALL (/ ss segs pl nl np r redo)
  (tf:begin)
  (princ "\nSelect all the parcels of the block (closed polylines): ")
  (if (setq ss (ssget '((0 . "LWPOLYLINE"))))
    (progn
      (setq segs (tf:segs ss)
            pl (tf:plist ss))
      ;; questions first (none with TF), then everything runs without stopping
      (setq nl (if pl (tf:number-parcels pl))
            np (tf:number-points ss))
      (setq r (tf:frame-choose segs nil))
      (setq redo (tf:erase-local ss segs (cdr np)))
      (if nl (tf:store-pnos nl))
      (tf:obst segs)
      (if nl (tf:label-parcels nl))
      (tf:label-dists segs)
      (tf:make-points (append redo (car np)))
      (tf:frame-draw r)
      (tf:report)
      (vla-ZoomWindow (vlax-get-acad-object)
        (vlax-3d-point (list (- (car r) (tf:mm 15.0)) (- (cadr r) (tf:mm 15.0)) 0.0))
        (vlax-3d-point (list (+ (caddr r) (tf:mm 15.0)) (+ (cadddr r) (tf:mm 15.0)) 0.0)))))
  (tf:end))

;; TF : one command, no questions - select the parcels and everything is done.
;; The frame data fields stay empty; fill them by hand or with TFDATA + TFFRAME.
(defun c:TF ()
  (setq *tf:quiet* T)
  (c:TFALL)
  (setq *tf:quiet* nil)
  (princ))

;;; ===========================================================================
;;;  TFADJ / TFROAD
;;; ===========================================================================

(defun c:TFADJ (/ a b p u lay)
  (tf:begin)
  (setq u (* (tf:get "K") (/ (tf:get "SCALE") 1000.0))
        lay (tf:lay "FRAME")
        a (getstring T "\nNeighbouring block - name and number (first line): ")
        b (getstring T "\nNeighbourhood / quarter (second line, Enter = none): "))
  (if (/= a "")
    (while (setq p (getpoint "\nPlace of the name (Enter = finish): "))
      (tf:text (list (car p) (+ (cadr p) (* 5.0 u))) (* 6.0 u) (strcat *tf:w-block* a) 0.0 lay 3 nil "A-ADJ")
      (if (/= b "")
        (tf:text (list (car p) (- (cadr p) (* 5.0 u))) (* 6.0 u) b 0.0 lay 3 nil "A-ADJ"))))
  (tf:end))

(defun c:TFROAD (/ w p q s)
  (tf:begin)
  (setq w (getstring "\nRoad width in metres (Enter = free text): "))
  (setq s (if (= w "")
            (getstring T "\nRoad text: ")
            (strcat *tf:w-road1* w *tf:w-road2*)))
  (if (/= s "")
    (while (and (setq p (getpoint "\nFirst point along the road (Enter = finish): "))
                (setq q (getpoint p "\nSecond point along the road: ")))
      (tf:text (list (/ (+ (car p) (car q)) 2.0) (/ (+ (cadr p) (cadr q)) 2.0))
               (tf:h "H_ROAD") s (tf:readable (angle p q)) (tf:lay "ROAD") 1 (tf:col "ROAD") "A-ROAD")))
  (tf:end))

;;; ===========================================================================
;;;  tables
;;; ===========================================================================

(defun tf:trow (x y cells ws h rh lay)
  (mapcar
    '(lambda (c w)
       (tf:text (list (+ x (/ w 2.0)) (- y (/ rh 2.0))) h c 0.0 lay 1 nil "T-TABLE")
       (setq x (+ x w)))
    cells
    ws))

;; INS   = top-right corner (Arabic table: first column on the right,
;;         extra columns of a long table continue to the left)
;; HEADS = header strings, ROWS = list of string lists, WS = widths (paper mm)
(defun tf:table (ins title heads rows ws / h rh lay tw maxr gap k chunk i x0 y0 y x)
  (setq h (tf:h "H_TABLE")
        rh (* 2.0 h)
        lay (tf:lay "TABLE")
        ws (reverse (mapcar 'tf:mm ws))
        heads (reverse heads)
        rows (mapcar 'reverse rows)
        tw (apply '+ ws)
        maxr (max 1 (fix (tf:get "TABLE_ROWS")))
        gap (* 2.0 rh)
        k 0)
  (while rows
    (setq chunk nil i 0)
    (while (and rows (< i maxr))
      (setq chunk (cons (car rows) chunk)
            rows (cdr rows)
            i (1+ i)))
    (setq chunk (reverse chunk)
          x0 (- (car ins) tw (* k (+ tw gap)))
          y0 (cadr ins))
    (tf:text (list (+ x0 (/ tw 2.0)) (+ y0 rh)) (* 1.2 h) title 0.0 lay 1 nil "T-TABLE")
    (tf:trow x0 y0 heads ws h rh lay)
    (setq y (- y0 rh))
    (foreach r chunk
      (tf:trow x0 y r ws h rh lay)
      (setq y (- y rh)))
    (setq i 0)
    (repeat (+ 2 (length chunk))
      (tf:line (list x0 (- y0 (* i rh))) (list (+ x0 tw) (- y0 (* i rh))) lay nil "T-TABLE")
      (setq i (1+ i)))
    (setq x x0)
    (tf:line (list x y0) (list x y) lay nil "T-TABLE")
    (foreach w ws
      (setq x (+ x w))
      (tf:line (list x y0) (list x y) lay nil "T-TABLE"))
    (setq k (1+ k))))

(defun tf:csv (suffix lines / fn f)
  (setq fn (strcat (getvar "DWGPREFIX")
                   (vl-filename-base (getvar "DWGNAME"))
                   suffix))
  (if (setq f (open fn "w"))
    (progn
      (foreach l lines (write-line l f))
      (close f)
      (princ (strcat "\nCSV file written: " fn)))
    (princ (strcat "\nCould not write CSV file: " fn))))

(defun c:TFCTABLE (/ pts ins dec rows lines)
  (tf:begin)
  (setq pts (tf:points-read))
  (cond
    ((null pts)
     (princ "\nNo numbered points found. Run TFPTS first."))
    ((setq ins (getpoint "\nTop-right corner of the coordinates table: "))
     (setq dec (fix (tf:get "DEC_COORD"))
           lines (list "No,E,N"))
     (foreach p pts
       (setq rows (cons (list (car p) (rtos (cadr p) 2 dec) (rtos (caddr p) 2 dec)) rows)
             lines (cons (strcat (car p) "," (rtos (cadr p) 2 dec) "," (rtos (caddr p) 2 dec))
                         lines)))
     (tf:table ins *tf:w-ctab* *tf:w-ctabh* (reverse rows) '(22.0 32.0 32.0))
     (tf:csv "-points.csv" (reverse lines))
     (princ (strcat "\n" (itoa (length pts)) " point(s) in the table."))))
  (tf:end))

(defun c:TFATABLE (/ pcs ins dec rows lines tot)
  (tf:begin)
  (setq pcs (tf:parcels-read))
  (cond
    ((null pcs)
     (princ "\nNo numbered parcels found. Run TFPARCEL first."))
    ((setq ins (getpoint "\nTop-right corner of the areas table: "))
     (setq dec (fix (tf:get "DEC_AREA"))
           tot 0.0
           lines (list "Parcel,Area_m2,Area_dunum"))
     (foreach p pcs
       (setq tot (+ tot (cadr p))
             rows (cons (list (car p) (rtos (cadr p) 2 dec) (rtos (/ (cadr p) 1000.0) 2 3))
                        rows)
             lines (cons (strcat (car p) ","
                                 (rtos (cadr p) 2 dec) ","
                                 (rtos (/ (cadr p) 1000.0) 2 3))
                         lines)))
     (setq rows (cons (list *tf:w-total* (rtos tot 2 dec) (rtos (/ tot 1000.0) 2 3)) rows))
     (tf:table ins *tf:w-atab* *tf:w-atabh* (reverse rows) '(24.0 30.0 30.0))
     (tf:csv "-areas.csv" (reverse lines))
     (princ (strcat "\n" (itoa (length pcs)) " parcel(s), total area = " (rtos tot 2 2) " m2"))))
  (tf:end))

(princ "\nTAFNISH 2 loaded. Type TF : one command finishes the whole sheet.")
(princ)
