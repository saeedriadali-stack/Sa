;;; ===========================================================================
;;;  TAFNISH.lsp  (version 2)  -  Finishing of land-settlement block sheets
;;;  AutoCAD / Civil 3D 2015 and later (plain AutoLISP + Visual LISP).
;;;
;;;  The file is pure ASCII on purpose: Arabic words written into the drawing
;;;  are stored as \U+XXXX codes, so the file loads the same way in every
;;;  AutoCAD version and Windows language.
;;;
;;;  Drawing units are METRES (grid coordinates E, N).
;;;  Layers, colours, lineweights, text styles and text heights follow the
;;;  model sheet (block 35, 1:1000), measured from its DXF file.
;;;
;;;  Commands
;;;    TF        ONE COMMAND: asks the sheet data first (Enter keeps the saved
;;;              value), then select the parcels and the whole sheet is
;;;              finished: numbers, areas, road names, side lengths (curved
;;;              sides: chord and offset), points, boundary lines between
;;;              the points, frame with the data written in it
;;;    TFALL     the same without the sheet data questions, but it asks how
;;;              to number parcels and points
;;;    TFDATA    sheet data (governorate, town, block name/number, names ...)
;;;    TFFRAME   frame chosen automatically (sheet size + scale), grid,
;;;              north arrow and all fixed/variable sheet texts
;;;    TFPARCEL  parcel numbers + areas (auto order / existing texts / pick)
;;;    TFDIST    side lengths (shared sides once), arranged without overlap
;;;    TFPTS     corner point circles + numbers: a corner on a survey point
;;;              (block reference on layer V-NODE, or a block with the
;;;              attribute tag POINT) takes its number, read from the block
;;;              attributes or from the texts inside the block definition
;;;              (layer V-NODE-TEXT first, nested blocks too); the other
;;;              corners take the free numbers between the numbers in use
;;;              (300 and 305 in use: 301 302 303 304), then continue after
;;;              the largest number
;;;    TFPICKNO  select by hand the survey point blocks whose numbers are
;;;              used (any layer); select nothing to read the whole drawing
;;;              again
;;;    TFADJ     name of a neighbouring block (two lines)
;;;    TFROADS   road names found automatically between the selected parcels
;;;    TFROAD    road label along two picked points (width / irregular road /
;;;              road yard / free text)
;;;    TFLINK    boundary lines between the corner points on layer B-PARCEL,
;;;              from circle to circle (TF draws them by itself)
;;;    TFDASH    make the boundaries you select dashed (silsal)
;;;    TFSOLID   make them continuous again (wall)
;;;    TFCTABLE  coordinates table of the numbered points (+ CSV file)
;;;    TFATABLE  areas table of the numbered parcels (+ CSV file)
;;;    TFCLEAR   erase what TAFNISH has drawn (by kind)
;;;    TFSET     settings (text heights, decimals ...)
;;;    TFLAY     create the layers of the model sheet (and, when asked,
;;;              give existing layers the model colours and lineweights)
;;;
;;;  EDIT THE LISTS BELOW to match the approved finishing specification.
;;; ===========================================================================

(vl-load-com)

;;; --- text styles:  name  font file  (a style already in the drawing is
;;;     used as it is; a missing one is made with the font of the model sheet)
(setq *tf:styles*
  '(("TF-ARABIC"   "arial.ttf")     ; Arabic words: frame, road names, tables
    ("DESCRIPTION" "swissc.ttf")    ; parcel numbers, point numbers, grid values
    ("diminsion"   "simplex.shx")   ; side lengths
    ("Standard"    "txt")))         ; parcel areas

;;; --- layers ------------------------------------------------------------------
;;;   key  layer-name  layer-colour  layer-lineweight (1/100 mm, -3 = default)
;;;   entity-colour (nil = ByLayer)  entity-lineweight (nil = ByLayer)  style
(setq *tf:layers*
  '(("PARCEL" "B-PARCEL"              1   30 nil nil nil)            ; parcel boundaries
    ("PNO"    "Num-Parcel"            7   -3 nil 9   "DESCRIPTION")  ; parcel numbers
    ("AREA"   "parcel area1"          7   -3 3   nil "Standard")     ; parcel areas
    ("DIST"   "Dimension"             50  13 2   nil "diminsion")    ; side lengths
    ("PT"     "Circle"                141 -3 nil 9   nil)            ; corner point circles
    ("PTNO"   "Description-Points"    8   -3 150 18  "DESCRIPTION")  ; corner point numbers
    ("GRID"   "grid"                  1   -3 8   nil nil)            ; grid crosses
    ("GRIDT"  "grid"                  1   -3 7   nil "DESCRIPTION")  ; grid ticks and values
    ("FRAME"  "frame"                 7   -3 nil nil nil)            ; frame and sheet texts
    ("NORTH"  "frame"                 7   -3 nil 9   nil)            ; north arrow, neighbour names
    ("ROAD"   "Rode name"             7   -3 nil 9   nil)            ; road names
    ("BLOCK"  "B-BLOCK"               3   53 nil nil nil)            ; block boundary
    ("BLD"    "Buildings"             4   13 nil nil nil)            ; buildings
    ("BLDN"   "Buildings Name"        7   -3 nil 9   nil)            ; building names
    ("CWALL"  "Cwall"                 40  13 nil nil nil)            ; walls
    ("STORE"  "Stores-Brix-Well-Cave" 3   13 nil nil nil)            ; stores, wells, caves
    ("BSIGN"  "block sign"            1   -3 nil nil nil)            ; block signs
    ("BOJ"    "BO-J"                  1   -3 nil nil nil)            ; (not in the block 35 file)
    ("PRESS"  "press sign"            222 -3 nil nil nil)
    ("NOAT"   "noat"                  220 -3 nil nil nil)
    ("TABLE"  "TF-TABLE"              7   -3 nil nil nil)            ; tables
    ("CHECK"  "TF-CHECK"              6   -3 nil nil nil)))          ; marks on labels to check by hand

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
    ("H_ROAD4"    . 1.5)     ; road name text height, roads up to 4 m and irregular roads
    ("H_YARD"     . 1.0)     ; text height of "road yard"
    ("ROAD_ON"    . 1.0)     ; 1 = TF writes the road names by itself, 0 = no
    ("ROAD_MIN"   . 2.0)     ; narrowest gap between parcels taken as a road (m)
    ("ROAD_MAX"   . 15.0)    ; widest gap between parcels taken as a road (m)
    ("ROAD_TOL"   . 0.5)     ; width change along a side that makes a road irregular (m)
    ("ROAD_RND"   . 0.3)     ; a width farther than this from a whole metre is irregular (m)
    ("ROAD_GAP"   . 45.0)    ; distance between two names along the same road
    ("LTS_DASH"   . 2.0)     ; linetype scale of the dashed (silsal) boundaries at 1:1000
    ("LINK_ON"    . 1.0)     ; 1 = TF draws the boundary lines between the points, 0 = no
    ("LINK_MOVE"  . 1.0)     ; 1 = closed outlines on B-PARCEL go to layer "parcel area1"
    ("NORTH_TXT"  . 0.0)     ; 1 = letter above the north arrow (block 35 has none)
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
    ("H_ROAD4"    "Road name text height, roads up to 4 m and irregular roads (paper mm)")
    ("H_YARD"     "Road yard text height (paper mm)")
    ("ROAD_ON"    "TF writes the road names by itself (1 = yes, 0 = no)")
    ("ROAD_MIN"   "Narrowest gap between parcels taken as a road (m)")
    ("ROAD_MAX"   "Widest gap between parcels taken as a road (m)")
    ("ROAD_TOL"   "Width change along a side that makes a road irregular (m)")
    ("ROAD_RND"   "Width farther than this from a whole metre is irregular (m)")
    ("ROAD_GAP"   "Distance between two names along the same road (paper mm)")
    ("LTS_DASH"   "Linetype scale of dashed (silsal) boundaries at 1:1000")
    ("LINK_ON"    "TF draws the boundary lines between the points (1 = yes, 0 = no)")
    ("LINK_MOVE"  "Move closed outlines from the boundary layer to the area layer (1 = yes, 0 = no)")
    ("NORTH_TXT"  "Letter above the north arrow (1 = yes, 0 = no)")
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

;;; --- sheet data asked by TF and TFDATA:  key  prompt  default  carry
;;; carry = T: the last value typed is also offered in the next drawing
(setq *tf:datalist*
  '(("GOV"     "Governorate"                          ""   T)
    ("TOWN"    "Town / village"                       ""   T)
    ("BNAME"   "Block name"                           ""   nil)
    ("BNO"     "Block number"                         ""   nil)
    ("DATE1"   "Demarcation from (date)"              ""   nil)
    ("DATE2"   "Demarcation to (date)"                ""   nil)
    ("OFFICER" "Settlement officer (name)"            ""   T)
    ("FIELD"   "Field measurements by"                ""   T)
    ("CALC"    "Computations and drafting by"         ""   T)
    ("AUDIT"   "Checked by (department)"              ""   T)
    ("AUDITN"  "Checked by (names)"                   ""   T)
    ("CHAIR"   "Head of the Land Authority (name)"    ""   T)
    ("RM"      "Type of the points not described"     "RM" T)))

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
(setq *tf:w-road-irr*  "\\U+0637\\U+0631\\U+064A\\U+0642 \\U+063A\\U+064A\\U+0631 \\U+0645\\U+0646\\U+062A\\U+0638\\U+0645")
(setq *tf:w-road-yard* "\\U+0633\\U+0627\\U+062D\\U+0629 \\U+0637\\U+0631\\U+064A\\U+0642")
(setq *tf:w-ctab*  "\\U+062C\\U+062F\\U+0648\\U+0644 \\U+0627\\U+0644\\U+0625\\U+062D\\U+062F\\U+0627\\U+062B\\U+064A\\U+0627\\U+062A")
(setq *tf:w-ctabh* '("\\U+0631\\U+0642\\U+0645 \\U+0627\\U+0644\\U+0646\\U+0642\\U+0637\\U+0629" "\\U+0634\\U+0631\\U+0642\\U+064A\\U+0627\\U+062A" "\\U+0634\\U+0645\\U+0627\\U+0644\\U+064A\\U+0627\\U+062A"))
(setq *tf:w-atab*  "\\U+062C\\U+062F\\U+0648\\U+0644 \\U+0627\\U+0644\\U+0645\\U+0633\\U+0627\\U+062D\\U+0627\\U+062A")
(setq *tf:w-atabh* '("\\U+0631\\U+0642\\U+0645 \\U+0627\\U+0644\\U+0642\\U+0637\\U+0639\\U+0629" "\\U+0627\\U+0644\\U+0645\\U+0633\\U+0627\\U+062D\\U+0629 \\U+06452" "\\U+0627\\U+0644\\U+0645\\U+0633\\U+0627\\U+062D\\U+0629 \\U+062F\\U+0648\\U+0646\\U+0645"))
(setq *tf:w-total* "\\U+0627\\U+0644\\U+0645\\U+062C\\U+0645\\U+0648\\U+0639")

;;; attribute tag that holds the point number in the survey point blocks
(setq *tf:survey-tag* "POINT")
;;; layers of the survey points (block references), compared without case
(setq *tf:survey-layers* '("V-NODE"))
;;; layers of the texts that hold the point number inside the survey point
;;; blocks, compared without case
(setq *tf:survey-text-layers* '("V-NODE-TEXT"))

;;; ===========================================================================
;;;  settings and small helpers
;;; ===========================================================================

(defun tf:doc () (vla-get-ActiveDocument (vlax-get-acad-object)))

(defun tf:get (key / v)
  (setq v (vlax-ldata-get "TAFNISH" key))
  (if (null v) (cdr (assoc key *tf:defaults*)) v))

(defun tf:put (key val) (vlax-ldata-put "TAFNISH" key val) val)

(defun tf:dget (key / v rec)
  (setq rec (assoc key *tf:datalist*))
  (cond
    ((setq v (vlax-ldata-get "TAFNISH" (strcat "D_" key))) v)
    ((and (cadddr rec) (setq v (getenv (strcat "TAFNISH_" key)))) v)
    (T (caddr rec))))

(defun tf:dput (key val)
  (vlax-ldata-put "TAFNISH" (strcat "D_" key) val)
  (if (cadddr (assoc key *tf:datalist*))
    (setenv (strcat "TAFNISH_" key) val))
  val)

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
            '(6 . "Continuous")
            (cons 370 (cadddr rec)))))
  name)

;; what the objects of a layer key get: (colour lineweight style), nil = ByLayer
(defun tf:col (key) (cddddr (assoc key *tf:layers*)))

;; colour and lineweight groups of C = nil, a colour number or a tf:col list
(defun tf:cl (c)
  (cond
    ((null c) nil)
    ((listp c)
     (append (if (car c) (list (cons 62 (car c))))
             (if (cadr c) (list (cons 370 (cadr c))))))
    (T (list (cons 62 c)))))

;; a text style of *tf:styles*; made when the drawing does not have it
(defun tf:sty (name / rec)
  (if (and (not (tblsearch "STYLE" name))
           (setq rec (assoc name *tf:styles*)))
    (entmake
      (list '(0 . "STYLE")
            '(100 . "AcDbSymbolTableRecord")
            '(100 . "AcDbTextStyleTableRecord")
            (cons 2 name)
            '(70 . 0)
            '(40 . 0.0)
            '(41 . 1.0)
            '(50 . 0.0)
            '(71 . 0)
            '(42 . 2.5)
            (cons 3 (cadr rec))
            '(4 . ""))))
  (if (tblsearch "STYLE" name) name "Standard"))

;; the style of the Arabic words
(defun tf:style () (tf:sty "TF-ARABIC"))

;; the style of C (a tf:col list); the Arabic style when it names none
(defun tf:styof (c)
  (if (and c (listp c) (caddr c))
    (tf:sty (caddr c))
    (tf:style)))

;; the DASHED linetype of the model sheet (dash 0.5, gap 0.25)
(defun tf:dashed ()
  (if (not (tblsearch "LTYPE" "DASHED"))
    (entmake
      (list '(0 . "LTYPE")
            '(100 . "AcDbSymbolTableRecord")
            '(100 . "AcDbLinetypeTableRecord")
            '(2 . "DASHED")
            '(70 . 0)
            '(3 . "Dashed __ __ __ __ __ __ __ __ __ __ __ __ __ _")
            '(72 . 65)
            '(73 . 2)
            '(40 . 0.75)
            '(49 . 0.5)
            '(74 . 0)
            '(49 . -0.25)
            '(74 . 0))))
  "DASHED")

;;; --- what TAFNISH draws is tagged, so it can be found and replaced ----------
;;;   P:<no>          parcel polyline that carries a parcel number
;;;   N:<no>          point circle that carries a point number
;;;   G-PTNO:<no>     number text of that point (plain G-PTNO in older drawings)
;;;   G-PNO:<handle>  G-AREA:<handle>  G-DIST  G-FRAME  G-FLAG
;;;   G-ROAD:<width>  road name written by TF / TFROADS (0 = irregular)
;;;   A-ADJ  A-ROAD   T-TABLE      (A-ROAD = road name placed by hand)
;;;   B-SIDE          one parcel side drawn again as silsal / wall
;;;   G-LINK          boundary line between two corner points (layer B-PARCEL)
;;;   G-CH:<side>     chord, offset and their lengths of a curved side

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

;; the parcel polylines the user selects. What TAFNISH drew itself (the
;; boundary lines between the points, chords, the frame ...) is taken out
;; of the selection, so a window over the whole sheet can be used again.
(defun tf:sel-parcels (/ ss i e k)
  (if (setq ss (ssget '((0 . "LWPOLYLINE"))))
    (progn
      (setq i (sslength ss))
      (while (> i 0)
        (setq i (1- i)
              e (ssname ss i)
              k (tf:xdget e))
        (if (and k (not (wcmatch k "P:*"))) (ssdel e ss)))
      (if (> (sslength ss) 0) ss))))

;; linetype scale of a dashed object so that it looks the same at every
;; plot scale and LTSCALE
(defun tf:lts ()
  (/ (* (tf:get "LTS_DASH") (/ (tf:get "SCALE") 1000.0))
     (max 1e-6 (getvar "LTSCALE"))))

;; a dashed line from A to B, colour and lineweight of its layer
(defun tf:dline (a b lay kind)
  (tf:dashed)
  (entmake
    (list '(0 . "LWPOLYLINE")
          '(100 . "AcDbEntity")
          (cons 8 lay)
          '(6 . "DASHED")
          (cons 48 (tf:lts))
          '(100 . "AcDbPolyline")
          '(90 . 2)
          '(70 . 0)
          (list 10 (car a) (cadr a))
          (list 10 (car b) (cadr b))
          (tf:xd kind))))

;; just: 0 left baseline, 1 middle centre, 2 right baseline, 3 centre baseline
(defun tf:text (pt h str ang lay just col kind / p)
  (setq p (list (car pt) (cadr pt) 0.0))
  (entmake
    (append
      (list '(0 . "TEXT") (cons 8 lay))
      (tf:cl col)
      (list (cons 10 p)
            (cons 40 h)
            (cons 1 str)
            (cons 50 ang)
            (cons 7 (tf:styof col)))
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
      (tf:cl col)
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

;; a multiline text centred on PT (the road names of the model sheet are
;; MTEXT in Arial)
(defun tf:mtext (pt h str ang lay col kind)
  (entmake
    (append
      (list '(0 . "MTEXT")
            '(100 . "AcDbEntity")
            (cons 8 lay))
      (tf:cl col)
      (list '(100 . "AcDbMText")
            (list 10 (car pt) (cadr pt) 0.0)
            (cons 40 h)
            '(41 . 0.0)
            '(71 . 5)
            '(72 . 5)
            (cons 1 str)
            (cons 7 (tf:styof col))
            (cons 50 ang)
            (tf:xd kind)))))

;; an open polyline with a width and a bulge at every vertex;
;; VS = list of (x y start-width end-width bulge)
(defun tf:plw (vs lay col kind)
  (entmake
    (append
      (list '(0 . "LWPOLYLINE")
            '(100 . "AcDbEntity")
            (cons 8 lay))
      (tf:cl col)
      (list '(100 . "AcDbPolyline")
            (cons 90 (length vs))
            '(70 . 0))
      (apply 'append
        (mapcar '(lambda (v)
                   (list (list 10 (car v) (cadr v))
                         (cons 40 (caddr v))
                         (cons 41 (cadddr v))
                         (cons 42 (nth 4 v))))
                vs))
      (list (tf:xd kind)))))

(defun tf:circle (c r lay col kind)
  (entmake
    (append
      (list '(0 . "CIRCLE") (cons 8 lay))
      (tf:cl col)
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

(defun c:TFLAY (/ k rec e d)
  (foreach l *tf:layers* (tf:lay (car l)))
  (foreach st *tf:styles* (tf:sty (car st)))
  (tf:dashed)
  (initget "Yes No")
  (setq k (getkword "\nGive the layers that were already in the drawing the colours and lineweights of the model sheet? [Yes/No] <No>: "))
  (if (= k "Yes")
    (foreach rec *tf:layers*
      (if (setq e (tblobjname "LAYER" (cadr rec)))
        (progn
          (setq d (entget e)
                d (subst (cons 62 (if (< (cdr (assoc 62 d)) 0) (- (caddr rec)) (caddr rec)))
                         (assoc 62 d) d)
                d (if (assoc 370 d)
                    (subst (cons 370 (cadddr rec)) (assoc 370 d) d)
                    (append d (list (cons 370 (cadddr rec))))))
          (entmod d)))))
  (princ "\nThe layers, text styles and the DASHED linetype of the model sheet are ready.")
  (princ))

(defun c:TFHELP ()
  (princ "\n--- TAFNISH 2 : finishing of settlement block sheets ---")
  (princ "\n TF        ONE COMMAND: asks the sheet data, then select the parcels")
  (princ "\n TFALL     the same without the data questions; asks how to number")
  (princ "\n TFDATA    sheet data (governorate, town, block name and number ...)")
  (princ "\n TFFRAME   automatic frame + grid + north arrow + sheet texts")
  (princ "\n TFPARCEL  parcel numbers + areas")
  (princ "\n TFDIST    side lengths")
  (princ "\n TFPTS     corner point circles + numbers (survey numbers, then the free numbers)")
  (princ "\n TFPICKNO  select the survey point blocks to use (Enter = whole drawing again)")
  (princ "\n TFADJ     name of a neighbouring block")
  (princ "\n TFROADS   road names found automatically between the selected parcels")
  (princ "\n TFROAD    road label by hand (width / irregular road / road yard / text)")
  (princ "\n TFLINK    boundary lines between the points, from circle to circle")
  (princ "\n TFDASH    selected boundaries become dashed (silsal)")
  (princ "\n TFSOLID   selected boundaries become continuous (wall)")
  (princ "\n TFCTABLE  coordinates table + CSV")
  (princ "\n TFATABLE  areas table + CSV")
  (princ "\n TFCLEAR   erase what TAFNISH has drawn")
  (princ "\n TFSET     settings      TFLAY  layers, styles, linetype")
  (princ))

;; ask every value that is written on the sheet. Enter keeps the value
;; shown, a single - empties the field.
(defun tf:ask-data (/ v cur)
  (princ "\nSheet data (Enter keeps the value shown, - empties it):")
  (foreach d *tf:datalist*
    (setq cur (tf:dget (car d))
          v (getstring T (strcat "\n" (cadr d) " <" cur ">: ")))
    (cond
      ((= v "-") (tf:dput (car d) ""))
      ((/= v "") (tf:dput (car d) v)))))

(defun c:TFDATA ()
  (tf:ask-data)
  (princ "\nSheet data saved in this drawing. Run TFFRAME to redraw the frame texts.")
  (princ))

(defun c:TFCLEAR (/ k n)
  (tf:begin)
  (initget "Dimensions Points parcelNumbers Roads Lines Frame Marks Tables All")
  (setq k (getkword "\nErase [Dimensions/Points/parcelNumbers/Roads/Lines/Frame/Marks/Tables/All] <Marks>: "))
  (setq n (tf:erase
            (cond
              ((= k "Dimensions") "G-DIST,G-CH:*")
              ((= k "Points") "G-PTNO*,N:*")
              ((= k "parcelNumbers") "G-PNO:*,G-AREA:*")
              ((= k "Roads") "G-ROAD*")
              ((= k "Lines") "G-LINK")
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
  (if (setq ss (tf:sel-parcels))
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
;; heights from its side; the chord and offset of a curved side carry the
;; key of that side. Returns the number erased.
(defun tf:erase-dists (segs / ss i e d c r n k keys)
  (setq n 0)
  (tf:grid-init (tf:mm 8.0))
  (tf:reg-segs segs)
  (foreach s segs
    (setq keys (cons (tf:key (cadddr s) 2) keys)))
  (if (setq ss (ssget "_X" '((0 . "TEXT,LWPOLYLINE") (-3 ("TAFNISH")))))
    (progn
      (setq i 0)
      (repeat (sslength ss)
        (setq e (ssname ss i)
              i (1+ i)
              k (tf:xdget e))
        (cond
          ((null k))
          ((wcmatch k "G-CH:*")
           (if (member (substr k 6) keys)
             (progn (entdel e) (setq n (1+ n)))))
          ((= k "G-DIST")
           (setq d (entget e))
           (if (= (cdr (assoc 0 d)) "TEXT")
             (progn
               (setq c (cdr (assoc 11 d))
                     r (* 5.1 (cdr (assoc 40 d))))
               (if (not (tf:free (tf:rect (- (car c) r) (- (cadr c) r)
                                          (+ (car c) r) (+ (cadr c) r))))
                 (progn (entdel e) (setq n (1+ n)))))))))))
  n)

;; write STR next to the point PM, along the angle A. OFFS = distances from
;; the line in text heights, SIDES = the side tried first and the other one
;; (1.0 = left of A), SL0 = length the text may slide along.
;; 1 = clear place found
(defun tf:put-dist (pm a str h0 offs sides sl0 lay col kind / h w sl c bx done best k)
  (foreach hf '(1.0 0.85 0.75 0.65 0.55)
    (if (not done)
      (progn
        (setq h (* hf h0)
              w (tf:tw str h)
              sl (max 0.0 (- sl0 w)))
        ;; next to the line first, then farther away; middle of the side first,
        ;; then slid along it; both sides of the line
        (foreach off offs
          (foreach f '(0.0 0.25 -0.25 0.45 -0.45)
            (if (or (= f 0.0) (> sl 1e-6))
              (foreach sd sides
                (if (not done)
                  (progn
                    (setq c (polar (polar pm a (* f sl)) (+ a (/ pi 2.0)) (* sd off h))
                          bx (tf:box c a (+ w (* 0.2 h)) (* 1.2 h)))
                    (if (tf:free bx) (setq done (list c h bx)))
                    (if (null best) (setq best (list c h bx))))))))))))
  (setq k (if done done best))
  (tf:text (car k) (cadr k) str a lay 1 col kind)
  (tf:reg (caddr k))
  (if (not done) (tf:flag (car k)))
  (if done 1 0))

;; a curved side, as on the model sheet: the straight chord between its two
;; points is drawn dashed, from circle to circle, with the chord length;
;; the offset from the middle of the chord to the curve is drawn dashed
;; with its length. The texts go on the side of the chord away from the curve.
(defun tf:place-arc (s h0 dec lay col / p q pm c cm sag a r sd kind a1 a2 n)
  (setq p (car s)
        q (cadr s)
        pm (cadddr s)
        c (distance p q)
        cm (list (/ (+ (car p) (car q)) 2.0) (/ (+ (cadr p) (cadr q)) 2.0))
        sag (distance cm pm)
        a (tf:readable (angle p q))
        r (tf:h "R_PT")
        kind (strcat "G-CH:" (tf:key pm 2))
        sd (if (> (+ (* (- (car pm) (car cm)) (cos (+ a (/ pi 2.0))))
                     (* (- (cadr pm) (cadr cm)) (sin (+ a (/ pi 2.0)))))
                  0.0)
             -1.0
             1.0))
  (if (> c (+ (* 2.0 r) (tf:mm 0.1)))
    (progn
      (setq a1 (polar p (angle p q) r)
            a2 (polar q (angle q p) r))
      (tf:dline a1 a2 lay kind)
      (tf:reg (list a1 a2))))
  (tf:dline cm pm lay kind)
  (tf:reg (list cm pm))
  (setq n (tf:put-dist cm a (rtos c 2 dec) h0 '(0.9 2.2 3.5 5.0)
                       (list sd (- sd)) 0.0 lay col kind))
  (if (>= sag (tf:get "MIN_DIST"))
    (tf:put-dist cm a (rtos sag 2 dec) h0 '(2.2 3.5 5.0 0.9)
                 (list sd (- sd)) 0.0 lay col kind))
  n)

;; place the length of one side; 1 = clear place found
(defun tf:place-dist (s h0 dec lay col)
  (if (and (tf:arc-p s) (> (distance (car s) (cadr s)) 0.005))
    (tf:place-arc s h0 dec lay col)
    (tf:put-dist (cadddr s) (tf:readable (angle (car s) (cadr s)))
                 (rtos (caddr s) 2 dec) h0 '(0.9 2.2 3.5 5.0) '(1.0 -1.0)
                 (if (tf:arc-p s) 0.0 (caddr s)) lay col "G-DIST")))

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
  (if (setq ss (tf:sel-parcels))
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

;; T when the layer name LAY is in the list LST, compared without case
(defun tf:lay-in (lay lst)
  (if (member (strcase lay) (mapcar 'strcase lst)) T))

;; T when S is a whole number: digits only, at least one
(defun tf:whole-p (s)
  (and (/= s "") (not (wcmatch s "*[~0-9]*"))))

;; text S without the MTEXT format codes (\P \L \fArial...; \H2; {...}) and
;; without the %%u %%o %%k codes of TEXT, trimmed
(defun tf:plain-text (s / i n c r)
  (setq i 1
        n (strlen s)
        r "")
  (while (<= i n)
    (setq c (substr s i 1))
    (cond
      ((and (= c "\\") (< i n))
       (setq c (substr s (1+ i) 1)
             i (+ i 2))
       (cond
         ((member c '("\\" "{" "}")) (setq r (strcat r c)))
         ((member c '("P" "N" "~")) (setq r (strcat r " ")))
         ((member c '("L" "l" "O" "o" "K" "k")))
         ;; codes with a value that ends at the next semicolon
         ((member c '("f" "F" "H" "h" "W" "w" "Q" "q" "T" "t" "A" "a" "C" "c" "p"))
          (while (and (<= i n) (/= (substr s i 1) ";"))
            (setq i (1+ i)))
          (setq i (1+ i)))
         ;; stacked text: the text is kept, its semicolon is not
         ((= c "S")
          (while (and (<= i n) (/= (substr s i 1) ";"))
            (setq r (strcat r (substr s i 1))
                  i (1+ i)))
          (setq i (1+ i)))
         (T (setq r (strcat r "\\" c)))))
      ((member c '("{" "}")) (setq i (1+ i)))
      ((and (= c "%") (<= (+ i 2) n) (= (substr s (1+ i) 1) "%")
            (member (strcase (substr s (+ i 2) 1)) '("U" "O" "K")))
       (setq i (+ i 3)))
      (T (setq r (strcat r c)
               i (1+ i)))))
  (vl-string-trim " \t\n\r" r))

;; whole string of the TEXT / MTEXT data D (long MTEXT: groups 3, then 1)
(defun tf:ent-text (d / s)
  (setq s "")
  (foreach x d
    (if (= (car x) 3) (setq s (strcat s (cdr x)))))
  (strcat s (cdr (assoc 1 d))))

;; attributes of the block reference E: list of (TAG value layer), nil for a
;; reference without attributes
(defun tf:survey-atts (e / a d al)
  (setq a (entnext e))
  (while (and a (= (cdr (assoc 0 (setq d (entget a)))) "ATTRIB"))
    (setq al (cons (list (strcase (cdr (assoc 2 d)))
                         (vl-string-trim " " (cdr (assoc 1 d)))
                         (cdr (assoc 8 d)))
                   al)
          a (entnext a)))
  (reverse al))

;; value of the first attribute of AL = ((TAG value layer) ...) with the tag
;; TG and a value that is not empty
(defun tf:survey-val (tg al)
  (vl-some '(lambda (x) (if (and (= (car x) tg) (/= (cadr x) "")) (cadr x))) al))

;; objects inside the definition of the block NAME, in the order of the
;; definition; the objects of a nested block reference follow its INSERT
;; (DEPTH = levels of nesting still followed, so a block that holds itself
;; cannot run for ever). List of (TYPE layer text tl):
;; text = value of a TEXT / MTEXT / ATTRIB / ATTDEF (ATTDEF: its default
;; value) without format codes and trimmed, nil for another object;
;; tl = T when the object, or a nested INSERT that holds it, lies on a layer
;; of *tf:survey-text-layers*. TL = T: the INSERT of this definition does.
(defun tf:block-items (name depth tl / e d ty lay k r)
  (if (setq e (tblobjname "BLOCK" name))
    (setq e (entnext e)))
  (while e
    (setq d (entget e)
          ty (cdr (assoc 0 d))
          lay (cond ((cdr (assoc 8 d))) ("0"))
          k (if (or tl (tf:lay-in lay *tf:survey-text-layers*)) T))
    (cond
      ((member ty '("ENDBLK" "SEQEND")))
      ((member ty '("TEXT" "MTEXT" "ATTRIB" "ATTDEF"))
       (setq r (cons (list ty lay
                           (tf:plain-text
                             (if (= ty "MTEXT")
                               (tf:ent-text d)
                               (cond ((cdr (assoc 1 d))) (""))))
                           k)
                     r)))
      (T
       (setq r (cons (list ty lay nil k) r))
       (if (and (= ty "INSERT") (> depth 0))
         (foreach x (tf:block-items (cdr (assoc 2 d)) (1- depth) k)
           (setq r (cons x r))))))
    (setq e (entnext e)))
  (reverse r))

;; point number written inside the definition of the block NAME (nested
;; blocks too, 4 levels): the first whole number on a layer of
;; *tf:survey-text-layers* or under a nested INSERT on such a layer, else the
;; first whole number; nil when there is none. The description is not used.
(defun tf:block-no (name / it)
  (setq it (vl-remove-if-not
             '(lambda (x) (and (caddr x) (tf:whole-p (caddr x))))
             (tf:block-items name 4 nil)))
  (cond
    ((vl-some '(lambda (x) (if (cadddr x) (caddr x))) it))
    (it (caddr (car it)))))

;; point number of the block reference E: (number source), source "A" = read
;; from an attribute, "B" = read inside the block definition; nil when the
;; block gives no number.
;; The attribute with the tag *tf:survey-tag* always counts. SV = T (a block
;; on a survey layer, or one selected with TFPICKNO): then a tag among PT#
;; PN NO NUM NUMBER POINTNO PNT, then the first attribute whose value is a
;; whole number, then the whole number inside the block definition.
(defun tf:survey-no (e sv / al no)
  (setq al (tf:survey-atts e)
        no (tf:survey-val (strcase *tf:survey-tag*) al))
  (if (and (null no) sv)
    (progn
      (foreach tg '("PT#" "PN" "NO" "NUM" "NUMBER" "POINTNO" "PNT")
        (if (null no) (setq no (tf:survey-val tg al))))
      ;; unknown tags: the first value made of digits only
      (if (null no)
        (setq no (vl-some '(lambda (x) (if (tf:whole-p (cadr x)) (cadr x))) al)))))
  (cond
    (no (list no "A"))
    ((and sv (setq no (tf:block-no (cdr (assoc 2 (entget e))))))
     (list no "B"))))

;; survey points of the block references of the selection set SS: list of
;; (x y no ename source), no and source nil for a block without a number.
;; The place is the insertion point of the reference. ANY = T: every block
;; is read with the rules of the survey layers; else a block on another
;; layer counts only with the attribute tag *tf:survey-tag*.
(defun tf:survey-read (ss any / i e d p sv k r)
  (setq i 0)
  (repeat (sslength ss)
    (setq e (ssname ss i)
          i (1+ i)
          d (entget e)
          sv (if (or any (tf:lay-in (cdr (assoc 8 d)) *tf:survey-layers*)) T)
          k (tf:survey-no e sv))
    (if (or k sv)
      (setq p (cdr (assoc 10 d))
            r (cons (list (car p) (cadr p) (car k) e (cadr k)) r))))
  (reverse r))

;; one survey point per place. R = ((x y no ename source) ...), no may be
;; nil. A second point at the place of a kept one (0.03 m) is dropped; when
;; the kept one has no number and the second has one, the second takes its
;; place.
(defun tf:survey-uniq (r / k dup keep)
  ;; sorted by x, so a point is compared only with the kept ones near it
  (setq r (tf:pick r (vl-sort-i r '(lambda (a b) (< (car a) (car b))))))
  (foreach s r
    (setq k keep
          dup nil)
    ;; 0.06: a point that took the place of a kept one lies up to 0.03 m
    ;; to the right of the place it has in the list
    (while (and k (not dup) (< (- (car s) (car (car k))) 0.06))
      (if (and (< (abs (- (car s) (car (car k)))) 0.03)
               (< (abs (- (cadr s) (cadr (car k)))) 0.03))
        (setq dup (car k)))
      (setq k (cdr k)))
    (cond
      ((not dup) (setq keep (cons s keep)))
      ((and (null (caddr dup)) (caddr s))
       (setq keep (subst s dup keep)))))
  (reverse keep))

;; (x y no) of the points of R = ((x y no ...) ...) that have a number
(defun tf:survey-xyn (r)
  (mapcar '(lambda (s) (list (car s) (cadr s) (caddr s)))
          (vl-remove-if '(lambda (s) (null (caddr s))) r)))

;; what the block reference E without a number holds: its attributes as
;; attribute TAG=[value] layer, then the objects inside its definition,
;; nested ones too, as TYPE layer [text] (40 at most)
(defun tf:survey-diag (e / s n)
  (setq s (strcat "first block without a number (" (cdr (assoc 2 (entget e))) "):")
        n 0)
  (foreach a (tf:survey-atts e)
    (setq s (strcat s (if (= n 0) " " ", ")
                    "attribute " (car a) "=[" (cadr a) "] " (caddr a))
          n (1+ n)))
  (foreach x (tf:block-items (cdr (assoc 2 (entget e))) 4 nil)
    (if (< n 40)
      (setq s (strcat s (if (= n 0) " " ", ")
                      (car x) " " (cadr x)
                      (if (caddr x) (strcat " [" (caddr x) "]") ""))))
    (setq n (1+ n)))
  (cond
    ((= n 0) (strcat s " nothing inside"))
    ((> n 40) (strcat s ", ... (" (itoa (- n 40)) " more)"))
    (T s)))

;; survey points: list of (x y no).
;; After TFPICKNO the list of the selected blocks is returned as it is and
;; the drawing is not read.
;; Else the block references (INSERT) of model space are read; only block
;; references are survey points. The place is the insertion point of the
;; reference. Two at the same place (0.03 m) count once.
;; On any layer: the block with the attribute tag *tf:survey-tag*.
;; On the layers of *tf:survey-layers* (V-NODE) every block, with or without
;; attributes: that tag when present; else a tag among PT# PN NO NUM NUMBER
;; POINTNO PNT; else the first attribute whose value is a whole number; else
;; the whole number written inside the block definition (TEXT / MTEXT /
;; ATTRIB / ATTDEF default, nested blocks too): first one on a layer of
;; *tf:survey-text-layers* (V-NODE-TEXT) or under a nested INSERT on such a
;; layer, else the first whole number. The description is not used.
;; A block without such a number is skipped.
;; One line reports the blocks, the numbers read from attributes, from
;; inside the blocks, and the blocks without a number; for the first block
;; without a number the objects inside its definition are listed.
(defun tf:survey (/ ss r na ni nn bad msg)
  (if *tf:survey-picked*
    *tf:survey-picked*
    (progn
      (if (setq ss (ssget "_X" '((0 . "INSERT") (410 . "Model"))))
        (setq r (tf:survey-uniq (tf:survey-read ss nil))))
      (setq na 0
            ni 0
            nn 0)
      (foreach s r
        (cond
          ((null (caddr s))
           (setq nn (1+ nn))
           (if (null bad) (setq bad (cadddr s))))
          ((= (nth 4 s) "B") (setq ni (1+ ni)))
          (T (setq na (1+ na)))))
      (if r
        (progn
          (setq msg (strcat "\nSurvey points: " (itoa (length r))
                            " survey point block(s), " (itoa na)
                            " number(s) read from attributes, " (itoa ni)
                            " from inside the blocks, " (itoa nn)
                            " block(s) without a number"))
          (if bad (setq msg (strcat msg "; " (tf:survey-diag bad))))
          (princ (strcat msg "."))))
      (tf:survey-xyn r))))

;; TFPICKNO : the survey point blocks are selected by hand. Every selected
;; block reference, whatever its layer, is read with the rules of the survey
;; layers; the list stays in *tf:survey-picked* and tf:survey returns it
;; instead of reading the drawing, until TFPICKNO is run again and nothing
;; is selected.
(defun c:TFPICKNO (/ ss r n bad)
  (princ "\nSelect the survey point blocks to use (Enter = clear): ")
  (if (setq ss (ssget '((0 . "INSERT"))))
    (progn
      (setq r (tf:survey-read ss T)
            n (length (vl-remove-if '(lambda (s) (null (caddr s))) r))
            bad (vl-some '(lambda (s) (if (null (caddr s)) (cadddr s))) r)
            *tf:survey-picked* (tf:survey-xyn (tf:survey-uniq r)))
      (princ (strcat "\n" (itoa (sslength ss)) " block(s) selected, "
                     (itoa n) " gave a number."))
      (if bad (princ (strcat "\nThe " (tf:survey-diag bad) ".")))
      (if *tf:survey-picked*
        (princ (strcat "\nTFPTS, TF and TFALL now take the survey numbers from these "
                       (itoa (length *tf:survey-picked*))
                       " point(s) only. TFPICKNO + Enter clears the selection."))
        (princ "\nNo number was read: the survey numbers are read from the whole drawing.")))
    (progn
      (setq *tf:survey-picked* nil)
      (princ "\nSelection cleared: the survey numbers are read from the whole drawing again.")))
  (princ))

;; whole number of the string S as an integer; nil when S is not a whole
;; number ("P41") or is too long for an integer
(defun tf:whole-int (s)
  (if (and (tf:whole-p s) (< (strlen s) 10)) (atoi s)))

;; decide the numbers of the corner points of the selection.
;; returns (new . old): two lists of (point number)
;; A corner within 0.03 m of a survey point takes its number. The other
;; corners take the free numbers between the numbers in use, from the
;; smallest upward: 300 and 305 in use give 301 302 303 304, then the free
;; numbers of the next gap; when all the gaps are filled the numbers continue
;; after the largest one. Numbers below the smallest number in use are not
;; filled; when no number is in use the numbers start at 1.
;; Numbers in use: all the survey numbers (of the drawing, or of the TFPICKNO
;; selection), a corner on them or not, the point numbers already on the
;; sheet, and the numbers given in this run. Only whole numbers count ("P41"
;; is ignored). With the answer Sequential the survey numbers are not read
;; and the gaps are those of the numbers already on the sheet.
;; (the command TF does not ask: survey numbers when found, north to south)
(defun tf:number-points (ss / old keys k all i ord n us hi sv pk hit new mode nh ng na)
  (foreach q (tf:points-read)
    (setq keys (cons (tf:key (cdr q) 2) keys)
          old (cons (list (cdr q) (car q)) old))
    (if (setq k (tf:whole-int (car q))) (setq us (cons k us))))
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
      (setq pk (if *tf:survey-picked* T)
            sv (tf:survey))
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
      ;; all the survey numbers are in use, a corner on them or not
      (foreach s sv
        (if (setq k (tf:whole-int (caddr s))) (setq us (cons k us))))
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
               (list p hit))
            all))
        (setq all (mapcar '(lambda (p) (list p nil)) all)))
      ;; US = numbers in use, ascending; N = the number given last. The
      ;; numbers of US up to N are dropped as N grows, so no number is given
      ;; twice and none in use is given.
      (setq us (vl-sort us '<)
            n 0
            nh 0
            ng 0
            na 0)
      (if us
        (setq n (car us)
              hi (car (reverse us))))
      (foreach x all
        (if (cadr x)
          (setq new (cons x new)
                nh (1+ nh))
          (progn
            (setq n (1+ n))
            (while (and us (<= (car us) n))
              (if (= (car us) n) (setq n (1+ n)))
              (setq us (cdr us)))
            (if (and hi (< n hi))
              (setq ng (1+ ng))
              (setq na (1+ na)))
            (setq new (cons (list (car x) (itoa n)) new)))))
      (setq new (reverse new))
      (if sv
        (princ (strcat "\n" (itoa (length sv)) " survey point number(s) "
                       (if pk
                         "from the blocks selected with TFPICKNO."
                         "read from the drawing."))))
      (princ (strcat "\n" (itoa nh) " corner point(s) took a survey number, "
                     (itoa ng) " took a free number between the numbers in use, "
                     (itoa na)
                     (if hi
                       " numbered after the largest number."
                       " numbered from 1 (no number in use).")))
      (if (and sv (= nh 0))
        (princ "\nNo corner point lies on a survey point block (tolerance 0.03 m)."))))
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
  (if (setq ss (tf:sel-parcels))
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
;;;  road names, found automatically
;;;
;;;  A road is the open strip between two parcels: it is not a polyline and
;;;  it has no layer. From three places on every parcel side (15 %, 50 % and
;;;  85 % of its length) a line is sent outwards, square to the side. When
;;;  all three meet a side of ANOTHER selected parcel that runs the same way
;;;  (within 25 degrees) at ROAD_MIN .. ROAD_MAX metres, the strip between
;;;  them is a road and the three distances are its width.
;;;    - width the same along the side (within ROAD_TOL) and a whole number
;;;      of metres (within ROAD_RND)  ->  "road, width N metres"
;;;    - otherwise                    ->  "irregular road"
;;;    - the three distances differ by more than 3 m: a junction or an open
;;;      place, nothing is written
;;;  The name is written on the centre line of the road, along the road.
;;;  A CLOSED polyline is a parcel, never a road: a strip whose middle lies
;;;  inside a closed polyline (a selected parcel, or any closed polyline on
;;;  the layers of the selected parcels) gets no name. The other side of a
;;;  road may also be an OPEN line on the boundary layer or on the block
;;;  boundary layer (edge of the block).
;;; ===========================================================================

;; angle between two directions, 0 .. pi/2
(defun tf:adiff (a b / d)
  (setq d (rem (abs (- a b)) pi))
  (min d (- pi d)))

;; distance along the unit direction N from S to the segment P-Q, or nil
(defun tf:ray (s n p q / ex ey den wx wy tt v)
  (setq ex (- (car q) (car p))
        ey (- (cadr q) (cadr p))
        den (- (* (car n) ey) (* (cadr n) ex)))
  (if (> (abs den) 1e-12)
    (progn
      (setq wx (- (car p) (car s))
            wy (- (cadr p) (cadr s))
            tt (/ (- (* wx ey) (* wy ex)) den)
            v (/ (- (* wx (cadr n)) (* wy (car n))) den))
      (if (and (> tt 1e-6) (>= v -1e-9) (<= v (+ 1.0 1e-9)))
        tt))))

;; the first parcel side met from S along N within RMAX.
;; RL = list of (index bounding-box outline [open]); an open outline is
;; not closed back to its first point.
;; Returns (distance index angle-of-that-side) or nil
(defun tf:road-cast (s n rl rmax / x2 y2 lx ly hx hy bb a d best)
  (setq x2 (+ (car s) (* rmax (car n)))
        y2 (+ (cadr s) (* rmax (cadr n)))
        lx (min (car s) x2)
        hx (max (car s) x2)
        ly (min (cadr s) y2)
        hy (max (cadr s) y2))
  (foreach r rl
    (setq bb (cadr r))
    (if (and (<= (car bb) hx) (>= (caddr bb) lx)
             (<= (cadr bb) hy) (>= (cadddr bb) ly))
      (progn
        (setq a (if (cadddr r) (car (caddr r)) (last (caddr r))))
        (foreach q (if (cadddr r) (cdr (caddr r)) (caddr r))
          (setq d (tf:ray s n a q))
          (if (and d (<= d rmax) (or (null best) (< d (- (car best) 1e-4))))
            (setq best (list d (car r) (angle a q))))
          (setq a q)))))
  best)

;; T when the point C lies inside one of CL = list of (bounding-box outline)
(defun tf:in-any (c cl / in b)
  (foreach x cl
    (setq b (car x))
    (if (and (not in)
             (>= (car c) (car b)) (<= (car c) (caddr b))
             (>= (cadr c) (cadr b)) (<= (cadr c) (cadddr b))
             (tf:inside c (cadr x)))
      (setq in T)))
  in)

;; what the roads are measured against, besides the selected parcels PL:
;; (closed open)
;;   closed = (bounding-box outline) of the selected parcels and of every
;;            other closed polyline on their layers: a road never lies in one
;;   open   = outlines of the open polylines and lines on the boundary layer
;;            and on the block boundary layer: the far side of a road
(defun tf:road-env (pl / lays ol own cl ss i e d k la pts)
  (foreach it pl
    (setq cl (cons (list (tf:bb (cadr it)) (cadr it)) cl)
          d (entget (car it))
          own (cons (cdr (assoc 5 d)) own)
          la (strcase (cdr (assoc 8 d))))
    (if (not (member la lays)) (setq lays (cons la lays))))
  (setq ol (list (strcase (cadr (assoc "PARCEL" *tf:layers*)))
                 (strcase (cadr (assoc "BLOCK" *tf:layers*)))))
  (if (setq ss (ssget "_X" '((0 . "LWPOLYLINE,LINE") (410 . "Model"))))
    (progn
      (setq i 0)
      (repeat (sslength ss)
        (setq e (ssname ss i)
              i (1+ i)
              d (entget e)
              k (tf:xdget e)
              la (strcase (cdr (assoc 8 d))))
        (cond
          ((member (cdr (assoc 5 d)) own))
          ;; drawn by TAFNISH itself
          ((and k (not (wcmatch k "P:*"))))
          ((tf:hidden (cdr (assoc 8 d))))
          ((= (cdr (assoc 0 d)) "LINE")
           (if (member la ol)
             (setq pts (cons (list (tf:2d (cdr (assoc 10 d))) (tf:2d (cdr (assoc 11 d)))) pts))))
          ((or (vlax-curve-isClosed e)
               (equal (vlax-curve-getStartPoint e) (vlax-curve-getEndPoint e) 1e-3))
           (if (member la lays)
             (progn
               (setq k (tf:poly e))
               (if (> (length k) 2)
                 (setq cl (cons (list (tf:bb k) k) cl))))))
          ((member la ol)
           (setq pts (cons (append (tf:poly e) (list (tf:2d (vlax-curve-getEndPoint e)))) pts)))))))
  (list cl pts))

;; the road strips next to the parcels PL (items of tf:plist); CL and OL
;; come from tf:road-env. Each strip:
;; (side-length centre angle width width-change narrowest-width)
(defun tf:road-cands (pl cl ol / rmin rmax par rl prl i a l n ang mid ds ok s h mn mx r)
  (setq rmin (tf:get "ROAD_MIN")
        rmax (tf:get "ROAD_MAX")
        par (* pi (/ 25.0 180.0))
        i 0)
  (foreach it pl
    (setq prl (cons (list i (tf:bb (cadr it)) (cadr it)) prl)
          i (1+ i)))
  (setq prl (reverse prl)
        rl prl
        i 0)
  (foreach o ol
    (setq i (1- i)
          rl (cons (list i (tf:bb o) o T) rl)))
  (foreach it prl
    (setq a (last (caddr it)))
    (foreach b (caddr it)
      (setq l (distance a b))
      (if (>= l 6.0)
        (progn
          (setq n (list (/ (- (cadr b) (cadr a)) l) (/ (- (car a) (car b)) l))
                ang (angle a b)
                mid (list (/ (+ (car a) (car b)) 2.0) (/ (+ (cadr a) (cadr b)) 2.0)))
          ;; N must point out of the parcel
          (if (tf:inside (list (+ (car mid) (* 0.05 (car n))) (+ (cadr mid) (* 0.05 (cadr n))))
                         (caddr it))
            (setq n (list (- (car n)) (- (cadr n)))))
          (setq ds nil ok T)
          (foreach f '(0.15 0.5 0.85)
            (if ok
              (progn
                (setq s (list (+ (car a) (* f (- (car b) (car a))))
                              (+ (cadr a) (* f (- (cadr b) (cadr a)))))
                      h (tf:road-cast s n rl rmax))
                (if (and h
                         (/= (cadr h) (car it))
                         (>= (car h) rmin)
                         (<= (tf:adiff (caddr h) ang) par)
                         ;; a closed polyline is a parcel, not a road
                         (not (tf:in-any (list (+ (car s) (* 0.5 (car h) (car n)))
                                               (+ (cadr s) (* 0.5 (car h) (cadr n))))
                                         cl)))
                  (setq ds (cons (car h) ds))
                  (setq ok nil)))))
          (if ok
            (progn
              ;; DS = the three widths, the one at the middle of the side second
              (setq mn (apply 'min ds)
                    mx (apply 'max ds))
              (if (<= (- mx mn) 3.0)
                (setq r (cons (list l
                                    (list (+ (car mid) (* 0.5 (cadr ds) (car n)))
                                          (+ (cadr mid) (* 0.5 (cadr ds) (cadr n))))
                                    ang
                                    (- (apply '+ ds) mn mx)
                                    (- mx mn)
                                    mn)
                              r)))))))
      (setq a b)))
  r)

;; erase the road names that an earlier run wrote next to the registered
;; sides (the register must hold the selected sides and nothing else).
;; Names placed by hand with TFROAD stay. Returns the number erased.
(defun tf:erase-roads (/ ss i e k c r n)
  (setq n 0)
  (if (setq ss (ssget "_X" '((0 . "MTEXT") (-3 ("TAFNISH")))))
    (progn
      (setq i 0)
      (repeat (sslength ss)
        (setq e (ssname ss i)
              i (1+ i)
              k (tf:xdget e))
        (if (and k (wcmatch k "G-ROAD:*"))
          (progn
            (setq c (cdr (assoc 10 (entget e)))
                  r (atof (substr k 8))
                  r (+ 1.0 (* 0.5 (if (> r 0.0) r (tf:get "ROAD_MAX")))))
            (if (not (tf:free (tf:rect (- (car c) r) (- (cadr c) r)
                                       (+ (car c) r) (+ (cadr c) r))))
              (progn (entdel e) (setq n (1+ n)))))))))
  n)

;; write the road names between the parcels PL. The longest sides first;
;; along one road a name is repeated every ROAD_GAP. A place that is
;; already taken (for example by a name written by hand) is left alone.
(defun tf:label-roads (pl / tol rnd gap h0 h4 lay col cands acc c a w n irr h
                          blocked dd off a2 bx nw ni nb env)
  (princ "\nRoad names ...")
  (setq tol (tf:get "ROAD_TOL")
        rnd (tf:get "ROAD_RND")
        gap (tf:mm (tf:get "ROAD_GAP"))
        h0 (tf:h "H_ROAD")
        h4 (tf:h "H_ROAD4")
        lay (tf:lay "ROAD")
        col (tf:col "ROAD")
        env (tf:road-env pl)
        cands (tf:road-cands pl (car env) (cadr env))
        cands (tf:pick cands (vl-sort-i cands '(lambda (x y) (> (car x) (car y)))))
        nw 0
        ni 0
        nb 0)
  (foreach cd cands
    (setq c (cadr cd)
          a (caddr cd)
          w (cadddr cd)
          n (fix (+ w 0.5))
          irr (or (> (nth 4 cd) tol) (> (abs (- w n)) rnd))
          h (min (if (or irr (<= n 4)) h4 h0) (* 0.4 (nth 5 cd)))
          blocked nil)
    (foreach ac acc
      (if (not blocked)
        (progn
          (setq dd (distance c (car ac)))
          (cond
            ;; two names on top of each other
            ((< dd (* 7.0 h)) (setq blocked T))
            ;; the same road already has a name near here
            ((and (< dd gap) (< (tf:adiff a (cadr ac)) (* pi (/ 25.0 180.0))))
             (setq off (abs (- (* (cos (cadr ac)) (- (cadr c) (cadr (car ac))))
                               (* (sin (cadr ac)) (- (car c) (car (car ac)))))))
             (if (< off (* 0.75 (max w (caddr ac)))) (setq blocked T)))))))
    (if (not blocked)
      (progn
        (setq a2 (tf:readable a)
              bx (tf:box c a2 (* 7.0 h) (* 1.2 h)))
        (if (tf:free bx)
          (progn
            (tf:mtext c h
                      (if irr *tf:w-road-irr* (strcat *tf:w-road1* (itoa n) *tf:w-road2*))
                      a2 lay col
                      (strcat "G-ROAD:" (if irr "0" (itoa n))))
            (tf:reg bx)
            (setq acc (cons (list c a w) acc))
            (if irr (setq ni (1+ ni)) (setq nw (1+ nw))))
          (setq nb (1+ nb))))))
  (princ (strcat " " (itoa nw) " road name(s) with a width, " (itoa ni) " irregular road(s)."))
  (if (> nb 0)
    (princ (strcat "\n" (itoa nb) " road place(s) were already taken by a text and got no name.")))
  (princ "\nCheck the road widths: they are measured between the selected parcels and the open boundary lines."))

(defun c:TFROADS (/ ss pl segs)
  (tf:begin)
  (princ "\nSelect the parcels on both sides of the roads (closed polylines): ")
  (if (setq ss (tf:sel-parcels))
    (if (setq pl (tf:plist ss))
      (progn
        (setq segs (tf:segs ss))
        (tf:grid-init (tf:mm 8.0))
        (tf:reg-segs segs)
        (if (> (tf:erase-roads) 0)
          (princ "\nThe road names written before between these parcels were replaced."))
        (tf:obst segs)
        (tf:label-roads pl))
      (princ "\nNo closed polylines in the selection.")))
  (tf:end))

;; road name by hand, along two picked points
(defun c:TFROAD (/ w p q s h n)
  (tf:begin)
  (initget 6 "Irregular Yard Text")
  (setq w (getreal "\nRoad width in metres or [Irregular road/Yard of a road/Text] <Text>: "))
  (cond
    ((= w "Irregular")
     (setq s *tf:w-road-irr*
           h (tf:h "H_ROAD4")))
    ((= w "Yard")
     (setq s *tf:w-road-yard*
           h (tf:h "H_YARD")))
    ((or (null w) (= w "Text"))
     (setq s (getstring T "\nRoad text: ")
           h (tf:h "H_ROAD")))
    (T
     (setq n (fix (+ w 0.5))
           s (strcat *tf:w-road1*
                     (if (equal w (float n) 0.005) (itoa n) (rtos w 2 1))
                     *tf:w-road2*)
           h (tf:h (if (<= w 4.0) "H_ROAD4" "H_ROAD")))))
  (if (/= s "")
    (while (and (setq p (getpoint "\nFirst point along the road (Enter = finish): "))
                (setq q (getpoint p "\nSecond point along the road: ")))
      (tf:mtext (list (/ (+ (car p) (car q)) 2.0) (/ (+ (cadr p) (cadr q)) 2.0))
                h s (tf:readable (angle p q)) (tf:lay "ROAD") (tf:col "ROAD") "A-ROAD")))
  (tf:end))

;;; ===========================================================================
;;;  TFDASH / TFSOLID : silsal (dashed) and wall (continuous) boundaries
;;;
;;;  On the model sheet a dashed boundary is a silsal and a continuous line
;;;  over the side is a wall. The dashed ones are open polylines on the
;;;  parcel layer with linetype DASHED, linetype scale 2.0 (at 1:1000),
;;;  default lineweight and linetype generation on, so the dashes also run
;;;  round the curves.
;;; ===========================================================================

;; give object E the look of a silsal (DASH = T) or of a wall (DASH = nil);
;; T when it worked (nil for an object on a locked layer)
(defun tf:edge-look (e dash / o lts)
  (setq o (vlax-ename->vla-object e)
        lts (tf:lts))
  (if dash (tf:dashed))
  (not
    (vl-catch-all-error-p
      (vl-catch-all-apply
        '(lambda ()
           (vla-put-Linetype o (if dash "DASHED" "ByLayer"))
           (vla-put-LinetypeScale o (if dash lts 1.0))
           (vla-put-Lineweight o (if dash -3 -1))
           (if (and dash (vlax-property-available-p o 'LinetypeGeneration))
             (vla-put-LinetypeGeneration o :vlax-true)))
        nil))))

;; one side of the closed parcel E, the one nearest to PICK, is drawn again
;; as an open polyline on the parcel layer and gets the look. A side that
;; was drawn again before is replaced.
(defun tf:edge-side (e pick dash / pp n j ed vs bs p q k ss i x)
  (setq pp (vlax-curve-getClosestPointTo e (trans pick 1 0))
        n (fix (+ 0.5 (vlax-curve-getEndParam e)))
        j (max 0 (min (fix (vlax-curve-getParamAtPoint e pp)) (1- n)))
        ed (entget e))
  (foreach d ed
    (cond
      ((= (car d) 10) (setq vs (cons (cdr d) vs)
                            bs (cons 0.0 bs)))
      ((= (car d) 42) (setq bs (cons (cdr d) (cdr bs))))))
  (setq vs (reverse vs)
        bs (reverse bs)
        p (nth j vs)
        q (nth (rem (1+ j) (length vs)) vs)
        k (tf:key (vlax-curve-getPointAtParam e (+ j 0.5)) 2))
  (if (setq ss (ssget "_X" '((0 . "LWPOLYLINE") (-3 ("TAFNISH")))))
    (progn
      (setq i 0)
      (repeat (sslength ss)
        (setq x (ssname ss i)
              i (1+ i))
        (if (and (= (tf:xdget x) "B-SIDE")
                 (= (tf:key (vlax-curve-getPointAtParam x 0.5) 2) k))
          (entdel x)))))
  (entmake
    (list '(0 . "LWPOLYLINE")
          '(100 . "AcDbEntity")
          (cons 8 (tf:lay "PARCEL"))
          '(100 . "AcDbPolyline")
          '(90 . 2)
          '(70 . 0)
          (cons 38 (if (assoc 38 ed) (cdr (assoc 38 ed)) 0.0))
          (list 10 (car p) (cadr p))
          (cons 42 (nth j bs))
          (list 10 (car q) (cadr q))
          (tf:xd "B-SIDE")))
  (tf:edge-look (entlast) dash))

(defun tf:edge-cmd (dash / what m ss i n nc sel e ty go)
  (tf:begin)
  (setq what (if dash "dashed (silsal)" "continuous (wall)")
        n 0
        nc 0)
  (initget "Objects Side")
  (setq m (getkword (strcat "\nMake boundaries " what
                            " - whole [Objects] or one [Side] of a closed parcel <Objects>: ")))
  (if (= m "Side")
    (progn
      (setq go T)
      (while go
        (setvar "ERRNO" 0)
        (setq sel (entsel (strcat "\nPick the side to make " what " (Enter = finish): ")))
        (cond
          ((null sel)
           (if (= (getvar "ERRNO") 7)
             (princ "\nNothing picked, try again.")
             (setq go nil)))
          (T
           (setq e (car sel)
                 ty (cdr (assoc 0 (entget e))))
           (cond
             ((and (= ty "LWPOLYLINE")
                   (vlax-curve-isClosed e)
                   (/= (tf:xdget e) "B-SIDE"))
              (if (tf:edge-side e (cadr sel) dash) (setq n (1+ n)))
              (if (and dash (= (strcase (cdr (assoc 8 (entget e)))) (strcase (tf:lay "PARCEL"))))
                (setq nc (1+ nc))))
             ((wcmatch ty "LWPOLYLINE,LINE,ARC,POLYLINE,SPLINE")
              (if (tf:edge-look e dash) (setq n (1+ n))))
             (T (princ "\nThat is not a boundary line.")))))))
    (if (setq ss (ssget '((0 . "LWPOLYLINE,LINE,ARC,POLYLINE,SPLINE"))))
      (progn
        (setq i 0)
        (repeat (sslength ss)
          (if (tf:edge-look (ssname ss i) dash) (setq n (1+ n)))
          (setq i (1+ i))))))
  (princ (strcat "\n" (itoa n) " boundary object(s) made " what "."))
  (if (> nc 0)
    (princ (strcat "\nNote: " (itoa nc) " of these sides lie on a closed outline that is on layer "
                   (tf:lay "PARCEL") " too and is continuous, so the dashes will not show."
                   "\nPut the closed outlines on layer " (tf:lay "AREA") " as on the model sheet.")))
  (tf:end))

(defun c:TFDASH () (tf:edge-cmd T))
(defun c:TFSOLID () (tf:edge-cmd nil))

;;; ===========================================================================
;;;  boundary lines between the corner points
;;;
;;;  On the model sheet layer B-PARCEL does not hold the closed outlines
;;;  (these are on layer "parcel area1"): every side is a line of its own,
;;;  from the circle of one corner point to the circle of the next, so no
;;;  line crosses a circle. A curved side keeps its curve. A side that is
;;;  not longer than two circle radii gets no line. A side shared by two
;;;  parcels is drawn once. These lines are the objects to make dashed
;;;  with TFDASH; a line that was dashed stays dashed when it is drawn again.
;;; ===========================================================================

;; erase the boundary lines drawn before on the sides SEGS (and the single
;; sides made by older TFDASH runs); returns the keys of the dashed ones
(defun tf:erase-links (segs / keys ss i e k m dk)
  (foreach s segs
    (setq keys (cons (tf:key (cadddr s) 2) keys)))
  (if (setq ss (ssget "_X" '((0 . "LWPOLYLINE") (-3 ("TAFNISH")))))
    (progn
      (setq i 0)
      (repeat (sslength ss)
        (setq e (ssname ss i)
              i (1+ i)
              k (tf:xdget e))
        (if (member k '("G-LINK" "B-SIDE"))
          (progn
            (setq m (tf:key (vlax-curve-getPointAtParam e 0.5) 2))
            (if (member m keys)
              (progn
                (setq k (cdr (assoc 6 (entget e))))
                (if (and k (= (strcase k) "DASHED"))
                  (setq dk (cons m dk)))
                (entdel e))))))))
  dk)

;; on the model sheet the closed outlines are on the area layer; the ones
;; of SS that are on the boundary layer are moved there. Returns how many.
(defun tf:outlines-move (ss / from to i e d n)
  (setq from (strcase (tf:lay "PARCEL"))
        to (tf:lay "AREA")
        i 0
        n 0)
  (repeat (sslength ss)
    (setq e (ssname ss i)
          i (1+ i)
          d (entget e))
    (if (and (vlax-curve-isClosed e)
             (= (strcase (cdr (assoc 8 d))) from)
             (entmod (subst (cons 8 to) (assoc 8 d) d)))
      (setq n (1+ n))))
  n)

;; the two ends and the bulge of the boundary line of side S, cut back by R
;; at both ends: (start end bulge), or nil for a side that is too short
(defun tf:link-geom (s r / p q d pm c cm sag b th rr x ph e d1 cr)
  (setq p (car s)
        q (cadr s)
        d (caddr s)
        pm (cadddr s)
        c (distance p q))
  (cond
    ((<= c (+ (* 2.0 r) (tf:mm 0.1))) nil)
    ((not (tf:arc-p s))
     (list (polar p (angle p q) r) (polar q (angle q p) r) 0.0))
    (T
     (setq cm (list (/ (+ (car p) (car q)) 2.0) (/ (+ (cadr p) (cadr q)) 2.0))
           sag (distance cm pm)
           b (/ (* 2.0 sag) c)                       ; size of the bulge
           th (* 4.0 (atan b))                       ; angle of the arc
           rr (/ c (* 2.0 (sin (/ th 2.0))))         ; its radius
           x (/ r (* 2.0 rr))
           ph (* 2.0 (atan x (sqrt (- 1.0 (* x x)))))  ; angle cut at each end
           th (- th (* 2.0 ph)))
     (if (> th 1e-3)
       (progn
         (setq e (nth 4 s)
               d1 (vlax-curve-getDistAtParam e (nth 5 s))
               b (/ (sin (/ th 4.0)) (cos (/ th 4.0)))
               ;; the curve lies right of P -> Q when it turns left
               cr (- (* (- (car q) (car p)) (- (cadr pm) (cadr p)))
                     (* (- (cadr q) (cadr p)) (- (car pm) (car p)))))
         (list (tf:2d (vlax-curve-getPointAtDist e (+ d1 (* rr ph))))
               (tf:2d (vlax-curve-getPointAtDist e (- (+ d1 d) (* rr ph))))
               (if (< cr 0.0) b (- b))))))))

;; draw the boundary lines of the sides SEGS; DK = keys of the sides that
;; were dashed before
(defun tf:link-sides (ss segs dk / r lay n nd ns g)
  (princ "\nBoundary lines between the points ...")
  (setq r (tf:h "R_PT")
        lay (tf:lay "PARCEL")
        n 0
        nd 0
        ns 0)
  (foreach s segs
    (if (setq g (tf:link-geom s r))
      (progn
        (tf:plw (list (list (car (car g)) (cadr (car g)) 0.0 0.0 (caddr g))
                      (list (car (cadr g)) (cadr (cadr g)) 0.0 0.0 0.0))
                lay nil "G-LINK")
        (setq n (1+ n))
        (if (and (member (tf:key (cadddr s) 2) dk)
                 (tf:edge-look (entlast) T))
          (setq nd (1+ nd))))
      (setq ns (1+ ns))))
  (princ (strcat " " (itoa n) " line(s) on layer " lay "."))
  (if (> nd 0)
    (princ (strcat "\n" (itoa nd) " of them were dashed before and are dashed again.")))
  (if (> ns 0)
    (princ (strcat "\n" (itoa ns) " side(s) are shorter than two circles and got no line.")))
  (if (> (tf:get "LINK_MOVE") 0.5)
    (if (> (setq n (tf:outlines-move ss)) 0)
      (princ (strcat "\n" (itoa n) " closed outline(s) moved from layer " lay " to layer "
                     (tf:lay "AREA") ", as on the model sheet (setting LINK_MOVE).")))))

(defun c:TFLINK (/ ss segs)
  (tf:begin)
  (princ "\nSelect the parcels (closed polylines): ")
  (if (setq ss (tf:sel-parcels))
    (progn
      (setq segs (tf:segs ss))
      (tf:link-sides ss segs (tf:erase-links segs))))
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
       (tf:free (tf:rect x1 y1 (+ x1 (* 300.0 u)) (+ y1 (* 165.0 u))))))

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
  (if (and (<= bw iw) (<= bh ih) (>= iw (* 540.0 u)) (>= ih (* 290.0 u)))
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
        h (* 4.5 u)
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
    (tf:text (list (+ x (* 0.11 h)) (- (+ y2 band) (* 0.23 u))) h (car pr) (* 1.5 pi) lay 0 c2 "G-FRAME")
    (tf:text (list (- x (* 1.15 h)) (- (+ y2 band) (* 0.23 u))) h (cadr pr) (* 1.5 pi) lay 0 c2 "G-FRAME")
    (tf:text (list (+ x (* 0.11 h)) (- y1 (* 0.23 u))) h (car pr) (* 1.5 pi) lay 0 c2 "G-FRAME")
    (tf:text (list (- x (* 1.15 h)) (- y1 (* 0.23 u))) h (cadr pr) (* 1.5 pi) lay 0 c2 "G-FRAME")
    (setq x (+ x step)))
  ;; northings: ticks and coordinates on the left and right bands
  (setq y gy)
  (while (< y (- y2 1e-6))
    (setq pr (tf:grid-parts y))
    (tf:line (list x1 y) (list (- x1 band) y) lay c2 "G-FRAME")
    (tf:line (list x2 y) (list (+ x2 band) y) lay c2 "G-FRAME")
    (tf:text (list (+ (- x1 band) (* 0.2 u)) (+ y (* 0.17 h))) h (car pr) 0.0 lay 0 c2 "G-FRAME")
    (tf:text (list (+ (- x1 band) (* 0.2 u)) (- y (* 1.085 h))) h (cadr pr) 0.0 lay 0 c2 "G-FRAME")
    (tf:text (list (+ x2 (* 0.1 u)) (+ y (* 0.17 h))) h (car pr) 0.0 lay 0 c2 "G-FRAME")
    (tf:text (list (+ x2 (* 0.1 u)) (- y (* 1.085 h))) h (cadr pr) 0.0 lay 0 c2 "G-FRAME")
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

;; north arrow, copied from the model sheet (block 35). Sizes in sheet mm:
;;   shaft      100 long, a point at the top, 3.5 wide at the foot
;;   head       two curved strokes (bulge 0.1813) from 6 left / right and
;;              16 below the tip, 1.5 wide at their foot, a point at the tip;
;;              the tip stands 3.02 above the top of the shaft
;;   cross bar  10.5 long, 1 wide, 23.51 below the top of the shaft
;; The model sheet has no letter on it; NORTH_TXT = 1 adds one above the tip.
;; X = axis, YT = tip of the head, U = drawing units per sheet millimetre
(defun tf:north (x yt u lay col / t0 yb)
  (setq t0 (- yt (* 3.02 u))
        yb (- t0 (* 23.51 u)))
  (tf:plw (list (list x t0 0.0 (* 3.5 u) 0.0)
                (list x (- t0 (* 100.0 u)) 0.0 0.0 0.0))
          lay col "G-FRAME")
  (tf:plw (list (list (- x (* 6.0 u)) (- yt (* 16.0 u)) (* 1.5 u) 0.0 0.1813)
                (list x yt 0.0 0.0 0.0))
          lay col "G-FRAME")
  (tf:plw (list (list (+ x (* 6.0 u)) (- yt (* 16.0 u)) (* 1.5 u) 0.0 -0.1813)
                (list x yt 0.0 0.0 0.0))
          lay col "G-FRAME")
  (tf:plw (list (list (+ x (* 5.25 u)) yb u u 0.0)
                (list (- x (* 5.25 u)) yb u u 0.0))
          lay col "G-FRAME")
  (if (> (tf:get "NORTH_TXT") 0.5)
    (tf:text (list x (+ yt (* 2.0 u))) (* 6.0 u) *tf:w-north* 0.0 lay 3 col "G-FRAME")))

;; first free place of a W x H box among the candidates (centre-x top-y)
(defun tf:spot (cands w h / r)
  (foreach c cands
    (if (and (null r)
             (tf:free (tf:rect (- (car c) (* 0.5 w)) (- (cadr c) h)
                               (+ (car c) (* 0.5 w)) (cadr c))))
      (setq r c)))
  (if r r (car cands)))

;; draw the frame R = (x1 y1 x2 y2 k name scale landscape)
(defun tf:frame-draw (r / x1 y1 x2 y2 u band lay pcs tot area count i y c cx)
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
  ;; bottom left: signatures (right ends and heights of the model sheet)
  (tf:text (list (+ x1 (* 97.3 u)) (+ y1 (* 148.7 u))) (* 6.0 u) *tf:sign1* 0.0 lay 2 nil "G-FRAME")
  (tf:text (list (+ x1 (* 97.3 u)) (+ y1 (* 131.0 u))) (* 6.0 u) (tf:dget "CHAIR") 0.0 lay 2 nil "G-FRAME")
  (tf:text (list (+ x1 (* 261.0 u)) (+ y1 (* 146.2 u))) (* 6.0 u) *tf:sign2* 0.0 lay 2 nil "G-FRAME")
  ;; scale: bottom middle, or the first free place
  (setq c (tf:spot (list (list cx (+ y1 (* 24.0 u)))
                         (list (+ x1 (* 365.0 u)) (+ y1 (* 24.0 u)))
                         (list (- x2 (* 270.0 u)) (+ y1 (* 24.0 u)))
                         (list cx (- y2 (* 8.0 u))))
                   (* 110.0 u) (* 14.0 u)))
  (tf:text (list (car c) (- (cadr c) (* 6.0 u))) (* 6.0 u)
           (strcat *tf:w-scale* (itoa (fix (nth 6 r))) "/1") 0.0 lay 3 nil "G-FRAME")
  ;; north arrow: under the title as on the model sheet, or the first free place
  (setq c (tf:spot (list (list (- x2 (* 60.5 u)) (- y2 (* 81.0 u)))
                         (list (- x2 (* 240.0 u)) (- y2 (* 16.0 u)))
                         (list cx (- y2 (* 16.0 u)))
                         (list (+ x1 (* 135.0 u)) (- y2 (* 16.0 u)))
                         (list (- x2 (* 25.0 u)) (+ (/ (+ y1 y2) 2.0) (* 53.0 u))))
                   (* 16.0 u) (* 108.0 u)))
  (tf:north (car c) (- (cadr c) (* 2.1 u)) u lay (tf:col "NORTH")))

(defun c:TFFRAME (/ ss segs sc r)
  (tf:begin)
  (princ "\nSelect the parcels / the block boundary (polylines): ")
  (if (setq ss (tf:sel-parcels))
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
;; boundary lines between the points of these sides, the
;; road names between the selected parcels, the circles and numbers of the
;; points on the selected corners, the check marks around the selection,
;; and the frame.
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
  ;; tf:erase-dists leaves the selected sides in the register
  (tf:erase-dists segs)
  (tf:erase-roads)
  (setq *tf:dk* (if (> (tf:get "LINK_ON") 0.5) (tf:erase-links segs)))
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

;; ASK = T: the sheet data are asked first, and nothing else is asked
(defun tf:all (ask / ss segs pl nl np r redo)
  (tf:begin)
  (if ask (tf:ask-data))
  (princ "\nSelect all the parcels of the block (closed polylines): ")
  (if (setq ss (tf:sel-parcels))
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
      ;; road names before the side lengths, so the lengths keep clear of them
      (if (and pl (> (tf:get "ROAD_ON") 0.5)) (tf:label-roads pl))
      (tf:label-dists segs)
      (tf:make-points (append redo (car np)))
      (if (> (tf:get "LINK_ON") 0.5) (tf:link-sides ss segs *tf:dk*))
      (tf:frame-draw r)
      (tf:report)
      (vla-ZoomWindow (vlax-get-acad-object)
        (vlax-3d-point (list (- (car r) (tf:mm 15.0)) (- (cadr r) (tf:mm 15.0)) 0.0))
        (vlax-3d-point (list (+ (caddr r) (tf:mm 15.0)) (+ (cadddr r) (tf:mm 15.0)) 0.0)))))
  (tf:end))

(defun c:TFALL () (tf:all nil))

;; TF : one command. It asks the data that are written on the sheet
;; (Enter keeps the saved value), then you select the parcels and everything
;; is done without another question; the data go straight into the frame.
(defun c:TF ()
  (setq *tf:quiet* T)
  (tf:all T)
  (princ))

;;; ===========================================================================
;;;  TFADJ
;;; ===========================================================================

(defun c:TFADJ (/ a b p u lay col)
  (tf:begin)
  (setq u (* (tf:get "K") (/ (tf:get "SCALE") 1000.0))
        lay (tf:lay "FRAME")
        col (tf:col "NORTH")
        a (getstring T "\nNeighbouring block - name and number (first line): ")
        b (getstring T "\nNeighbourhood / quarter (second line, Enter = none): "))
  (if (/= a "")
    (while (setq p (getpoint "\nPlace of the name (Enter = finish): "))
      (tf:text (list (car p) (+ (cadr p) (* 5.0 u))) (* 6.0 u) (strcat *tf:w-block* a) 0.0 lay 3 col "A-ADJ")
      (if (/= b "")
        (tf:text (list (car p) (- (cadr p) (* 5.0 u))) (* 6.0 u) b 0.0 lay 3 col "A-ADJ"))))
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

(princ "\nTAFNISH 2 loaded. Type TF : it asks the sheet data, then finishes the whole sheet. TFPICKNO : select the survey point blocks by hand.")
(princ)
