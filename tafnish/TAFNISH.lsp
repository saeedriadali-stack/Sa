;;; ===========================================================================
;;;  TAFNISH.lsp  (version 2)  -  Finishing of land-settlement block sheets
;;;  AutoCAD / Civil 3D 2015 and later (plain AutoLISP + Visual LISP).
;;;  Designer: Eng. Saeed Riad Ali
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
;;;              the points, buildings and sheds, frame with the data
;;;              written in it. The parcels are numbered again from 1, one
;;;              group of touching parcels after the other: the groups in
;;;              rows from the top, every row from left to right, and inside
;;;              a group from left to right along parcels that touch
;;;    TFALL     the same without the sheet data questions, but it asks how
;;;              to number parcels and points
;;;    TFDATA    sheet data (governorate, town, block name/number, names ...)
;;;    TFFRAME   frame chosen automatically (sheet size + scale), grid,
;;;              north arrow and all fixed/variable sheet texts
;;;    TFPARCEL  parcel numbers + areas (auto order / existing texts / pick)
;;;    TFDIST    side lengths (shared sides once), arranged without overlap; a
;;;              length already written by hand next to its side stays and is
;;;              not written again
;;;    TFPTS     corner point circles + numbers. A vertex on a straight side
;;;              gets no point, unless a survey point or a corner of another
;;;              parcel is there. A corner on a survey point
;;;              (block reference on layer V-NODE, or a block with the
;;;              attribute tag POINT) takes its number, read from the block
;;;              attributes or from the texts inside the block definition
;;;              (layer V-NODE-TEXT first, nested blocks too); the other
;;;              corners take the free numbers between the numbers in use
;;;              (300 and 305 in use: 301 302 303 304), then continue after
;;;              the largest number. A survey number without a corner stays
;;;              reserved. Old circles without a corner are erased
;;;    TFPICKNO  select by hand the survey point blocks whose numbers are
;;;              used (any layer); select nothing to read the whole drawing
;;;              again
;;;    TFADJ     name of a neighbouring block (two lines)
;;;    TFROADS   road names found automatically between the selected parcels
;;;    TFROAD    road label along two picked points (width / irregular road /
;;;              road yard / free text)
;;;    TFLINK    boundary lines between the corner points on layer B-PARCEL,
;;;              from circle to circle (TF draws them by itself)
;;;    TFBLD     buildings and sheds of the selected parcels: closed outline,
;;;              name, hatch and press sign (TF and TFALL do it by themselves,
;;;              setting BLD_ON)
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
    ("BLDN"   "Buildings Name"        7   -3 nil 9   "DESCRIPTION")  ; building names
    ("HATCH"  "hatch"                 7   -3 30  nil nil)            ; hatches of buildings and sheds
    ("CWALL"  "Cwall"                 40  13 nil nil nil)            ; walls
    ("STORE"  "Stores-Brix-Well-Cave" 3   13 nil nil nil)            ; stores, wells, caves
    ("BSIGN"  "block sign"            1   -3 nil nil nil)            ; block signs
    ("BOJ"    "BO-J"                  1   -3 nil nil nil)            ; (not in the block 35 file)
    ("PRESS"  "press sign"            222 -3 nil 9   nil)            ; press signs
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
    ("STR_TOL"    . 0.02)    ; a vertex nearer than this to a straight side is not a corner (m)
    ("BLD_ON"     . 1.0)     ; 1 = TF finishes the buildings and sheds, 0 = no
    ("H_BLD"      . 1.6)     ; building name text height
    ("H_BRX"      . 1.0)     ; shed name text height
    ("BLD_GAP"    . 0.5)     ; widest gap closed between two loose ends of a building (m)
    ("BLD_TOL"    . 0.6)     ; a building may enter another parcel by this much (m)
    ("BLD_MIN"    . 4.0)     ; smallest building (m2)
    ("S_DOTS"     . 0.7)     ; scale of the building hatch DOTS at 1:1000
    ("S_ZIG"      . 5.0)     ; scale of the shed hatch ZIGZAG at 1:1000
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
    ("STR_TOL"    "Vertex nearer than this to a straight side is not a corner (m)")
    ("BLD_ON"     "TF finishes the buildings and sheds (1 = yes, 0 = no)")
    ("H_BLD"      "Building name text height (paper mm)")
    ("H_BRX"      "Shed name text height (paper mm)")
    ("BLD_GAP"    "Widest gap closed between two loose ends of a building (m)")
    ("BLD_TOL"    "Building may enter another parcel by this much (m)")
    ("BLD_MIN"    "Smallest building (m2)")
    ("S_DOTS"     "Scale of the building hatch DOTS at 1:1000")
    ("S_ZIG"      "Scale of the shed hatch ZIGZAG at 1:1000")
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
;;; words of the buildings: "building", "existing", and "brix" (shed)
(setq *tf:w-bld1* "\\U+0628\\U+0646\\U+0627\\U+0621")
(setq *tf:w-bld2* "\\U+0642\\U+0627\\U+0626\\U+0645")
(setq *tf:w-brix* "\\U+0628\\U+0631\\U+0643\\U+0633")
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

;;; layers (keys of *tf:layers*) whose polylines are never parcels: they are
;;; left out when a window over the sheet selects them
(setq *tf:not-parcels*
  '("DIST" "PT" "PTNO" "GRID" "GRIDT" "FRAME" "ROAD" "BLOCK" "BLD" "BLDN" "HATCH"
    "CWALL" "STORE" "BSIGN" "BOJ" "PRESS" "NOAT" "TABLE" "CHECK"))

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

;; a linetype with one dash and one gap; made when it is missing
(defun tf:ltype (name txt dash gap)
  (if (not (tblsearch "LTYPE" name))
    (entmake
      (list '(0 . "LTYPE")
            '(100 . "AcDbSymbolTableRecord")
            '(100 . "AcDbLinetypeTableRecord")
            (cons 2 name)
            '(70 . 0)
            (cons 3 txt)
            '(72 . 65)
            '(73 . 2)
            (cons 40 (- dash gap))
            (cons 49 dash)
            '(74 . 0)
            (cons 49 gap)
            '(74 . 0))))
  name)

;; the DASHED linetype of the model sheet (dash 0.5, gap 0.25)
(defun tf:dashed ()
  (tf:ltype "DASHED" "Dashed __ __ __ __ __ __ __ __ __ __ __ __ __ _" 0.5 -0.25))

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
;;;   G-BO:<x,y> G-BN:<x,y> G-BH:<x,y> G-BP:<x,y> G-BF:<x,y>
;;;                   outline, name, hatch, press sign and check mark of the
;;;                   building or shed with its centre at x,y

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
;; boundary lines between the points, chords, the frame ...) and what lies on
;; the layers of *tf:not-parcels* (buildings, walls ...) is taken out of the
;; selection, so a window over the whole sheet can be used. Open lines are
;; used only when the selection holds no closed outline.
(defun tf:sel-parcels (/ ss i e k no op n)
  (foreach q *tf:not-parcels*
    (setq no (cons (strcase (cadr (assoc q *tf:layers*))) no)))
  (setq n 0)
  (if (setq ss (ssget '((0 . "LWPOLYLINE"))))
    (progn
      (setq i (sslength ss))
      (while (> i 0)
        (setq i (1- i)
              e (ssname ss i)
              k (tf:xdget e))
        (cond
          ((and k (wcmatch k "P:*")))
          (k (ssdel e ss))
          ((member (strcase (cdr (assoc 8 (entget e)))) no)
           (ssdel e ss)
           (setq n (1+ n)))
          ((not (or (vlax-curve-isClosed e)
                    (equal (vlax-curve-getStartPoint e) (vlax-curve-getEndPoint e) 1e-3)))
           (setq op (cons e op)))))
      (if (< (length op) (sslength ss))
        (foreach q op
          (ssdel q ss)
          (setq n (1+ n))))
      (if (> n 0)
        (princ (strcat "\n" (itoa n) " selected polyline(s) are not parcels (open, or on the layers of buildings, walls ...) and were left out.")))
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
  (setq *tf:sv* nil *tf:grid* nil *tf:quiet* nil *tf:used* nil *tf:usedbk* nil *tf:nbbk* nil *tf:svall* nil)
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

;; width of the text STR of the height H in the style of C (a tf:col list),
;; measured by AutoCAD; 0.8 of the height for every letter when it cannot be
(defun tf:tw (str h c / b)
  (setq b (vl-catch-all-apply 'textbox
            (list (list '(0 . "TEXT") (cons 1 str) (cons 40 h)
                        '(41 . 1.0) (cons 7 (tf:styof c))))))
  (if (and b (listp b) (> (- (car (cadr b)) (car (car b))) 0.0))
    (- (car (cadr b)) (car (car b)))
    (* 0.8 h (strlen str))))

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

;; the place a text takes: A B = corners of its upright bounding box, ANG its
;; direction, H its height. The upright box of a slanted text is much larger
;; than the text; the middle is the same
(defun tf:turned (a b ang h / bw bh c s w)
  (setq bw (- (car b) (car a))
        bh (- (cadr b) (cadr a))
        ang (if ang ang 0.0)
        c (abs (cos ang))
        s (abs (sin ang))
        w (if (> c s) (/ (- bw (* h s)) c) (/ (- bh (* h c)) s)))
  (if (or (< (min c s) 0.02) (<= w 0.0))
    (tf:rect (car a) (cadr a) (car b) (cadr b))
    (tf:box (list (/ (+ (car a) (car b)) 2.0) (/ (+ (cadr a) (cadr b)) 2.0))
            ang w h)))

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
                (tf:reg (tf:turned a b (cdr (assoc 50 d))
                                   (if (and (= (cdr (assoc 0 d)) "MTEXT")
                                            (> (cond ((cdr (assoc 43 d))) (0.0)) 0.0))
                                     (cdr (assoc 43 d))
                                     (cdr (assoc 40 d)))))))))))))

;; a circle as a figure with eight sides
(defun tf:oct (c r / a k)
  (setq k (/ r (cos (/ pi 8.0)))
        a (/ pi 8.0))
  (mapcar '(lambda (i) (polar (tf:2d c) (+ a (* i (/ pi 4.0))) k)) '(0 1 2 3 4 5 6 7)))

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
          (tf:reg (tf:oct c r)))))))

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
  (tf:ltype "DASHED2" "Dashed (.5x) _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _" 0.25 -0.125)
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
  (princ "\n TFBLD     buildings and sheds: outline, name, hatch, press sign")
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
  (initget "Dimensions Points parcelNumbers Roads Lines Buildings Frame Marks Tables All")
  (setq k (getkword "\nErase [Dimensions/Points/parcelNumbers/Roads/Lines/Buildings/Frame/Marks/Tables/All] <Marks>: "))
  (setq n (tf:erase
            (cond
              ((= k "Dimensions") "G-DIST,G-CH:*")
              ((= k "Points") "G-PTNO*,N:*")
              ((= k "parcelNumbers") "G-PNO:*,G-AREA:*")
              ((= k "Roads") "G-ROAD*")
              ((= k "Lines") "G-LINK")
              ((= k "Buildings") "G-B?:*")
              ((= k "Frame") "G-FRAME")
              ((= k "Tables") "T-TABLE")
              ((= k "All") "G-*,N:*,A-*,T-*")
              (T "G-FLAG,G-BF:*"))))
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

;;; --- order of the parcels ---------------------------------------------------
;;; From left to right and from the top to the bottom, so that two numbers
;;; that follow each other lie on parcels that touch wherever possible:
;;;   - parcels that touch each other form a group; the roads separate the
;;;     groups. A group is finished before the next one begins;
;;;   - the groups are taken in rows from the top of the sheet, every row from
;;;     left to right;
;;;   - a group starts at its upper left parcel. The next parcel is one that
;;;     touches the last one and does not lie to the left of it: the higher
;;;     and the nearer one first, and first the one that would be left alone
;;;     (few neighbours without a number). When there is none the numbers go
;;;     on at the upper left parcel that is still without a number;
;;;   - at the end a parcel whose number does not follow a neighbour is moved
;;;     to a place in the group where it does.

;; outward direction and length of the common boundary of the outlines A
;; and B: (x y length), x y = unit vector from A to B; nil when they do not
;; touch along at least 0.3 m
(defun tf:common (a b / p l ux uy sg wx wy c t1 t2 h1 h2 len)
  (setq p (last a)
        sg (if (tf:ccw a) 1.0 -1.0)
        wx 0.0 wy 0.0 len 0.0)
  (foreach q a
    (setq l (distance p q))
    (if (> l 0.05)
      (progn
        (setq ux (/ (- (car q) (car p)) l)
              uy (/ (- (cadr q) (cadr p)) l)
              c (last b))
        (foreach d b
          (setq t1 (+ (* ux (- (car c) (car p))) (* uy (- (cadr c) (cadr p))))
                t2 (+ (* ux (- (car d) (car p))) (* uy (- (cadr d) (cadr p))))
                h1 (min (max t1 t2) l)
                h2 (max (min t1 t2) 0.0))
          (if (and (> (- h1 h2) 0.05)
                   (< (abs (- (* ux (- (cadr c) (cadr p))) (* uy (- (car c) (car p))))) 0.15)
                   (< (abs (- (* ux (- (cadr d) (cadr p))) (* uy (- (car d) (car p))))) 0.15))
            (setq h1 (- h1 h2)
                  len (+ len h1)
                  wx (+ wx (* sg uy h1))
                  wy (- wy (* sg ux h1))))
          (setq c d))))
    (setq p q))
  (setq l (sqrt (+ (* wx wx) (* wy wy))))
  (if (and (>= len 0.3) (> l 1e-6))
    (list (/ wx l) (/ wy l) len)))

;; T when the outline PTS runs counterclockwise
(defun tf:ccw (pts / b p s)
  (setq b (car pts)
        p (last pts)
        s 0.0)
  (foreach q pts
    (setq s (+ s (- (* (- (car p) (car b)) (- (cadr q) (cadr b)))
                    (* (- (car q) (car b)) (- (cadr p) (cadr b)))))
          p q))
  (> s 0.0))

;; which of the parcels RS = ((index box centre outline item) ...) touch:
;; ((index (other x y) ...) ...), x y = direction to the other one
(defun tf:ord-near (rs / l a v nb r)
  (setq nb (mapcar '(lambda (q) (list (car q))) rs)
        l rs)
  (while l
    (setq a (car l)
          l (cdr l))
    (foreach b l
      (if (and (tf:bb-touch (cadr a) (cadr b) 0.2)
               (setq v (tf:common (cadddr a) (cadddr b))))
        (progn
          (setq r (assoc (car a) nb)
                nb (subst (cons (car r) (cons (list (car b) (car v) (cadr v)) (cdr r))) r nb)
                r (assoc (car b) nb)
                nb (subst (cons (car r) (cons (list (car a) (- (car v)) (- (cadr v))) (cdr r)))
                          r nb))))))
  nb)

;; the groups of parcels that touch each other: lists of records of RS
(defun tf:ord-groups (rs nb / left g todo c r)
  (setq left rs)
  (while left
    (setq todo (list (car left))
          left (cdr left)
          g nil)
    (while todo
      (setq c (car todo)
            todo (cdr todo)
            g (cons c g))
      (foreach q (cdr (assoc (car c) nb))
        (if (setq c (assoc (car q) left))
          (setq todo (cons c todo)
                left (vl-remove c left)))))
    (setq r (cons (reverse g) r)))
  (reverse r))

;; the groups GS in rows from the top, every row from left to right. A row is
;; the highest group left and the groups whose height overlaps it by half
(defun tf:ord-rows (gs / l s a b row out)
  (foreach g gs
    (setq a (mapcar 'cadr g)
          l (cons (list (list (apply 'min (mapcar 'car a)) (apply 'min (mapcar 'cadr a))
                              (apply 'max (mapcar 'caddr a)) (apply 'max (mapcar 'cadddr a)))
                        g)
                  l)))
  (while l
    (setq s nil
          row nil)
    (foreach q l
      (if (or (null s) (> (cadddr (car q)) (cadddr s))) (setq s (car q))))
    (foreach q l
      (setq b (car q))
      (if (or (eq b s)
              (>= (- (min (cadddr b) (cadddr s)) (max (cadr b) (cadr s)))
                  (* 0.5 (min (- (cadddr b) (cadr b)) (- (cadddr s) (cadr s))))))
        (setq row (cons q row))))
    (foreach q row (setq l (vl-remove q l)))
    (foreach q (vl-sort row '(lambda (x y) (< (car (car x)) (car (car y)))))
      (setq out (cons (cadr q) out))))
  (reverse out))

;; walk through the group G; U = the usual size of a parcel. Returns the
;; indexes in order
(defun tf:ord-walk (g nb u / left c best bs s n k out)
  (setq left g)
  (while left
    (setq best nil)
    (if c
      (foreach q (cdr (assoc (car c) nb))
        (if (and (>= (cadr q) -0.5) (setq n (assoc (car q) left)))
          (progn
            ;; neighbours of N that are still without a number
            (setq k 0)
            (foreach m (cdr (assoc (car n) nb))
              (if (and (>= (cadr m) -0.5) (assoc (car m) left)) (setq k (1+ k))))
            (setq s (+ (* 0.5 k)
                       (/ (- (cadr (caddr c)) (cadr (caddr n))) u)
                       (* 0.3 (/ (- (car (caddr n)) (car (caddr c))) u))))
            (if (or (null best) (< s bs)) (setq best n bs s))))))
    (if (null best)
      (foreach n left
        (setq s (- (* 0.5 (car (cadr n))) (cadddr (cadr n))))
        (if (or (null best) (< s bs)) (setq best n bs s))))
    (setq left (vl-remove best left)
          c best
          out (cons (car c) out)))
  (reverse out))

;; 1 when the parcel B touches A and does not lie left of it or above it
(defun tf:ord-step (a b nb / q)
  (if (and a b
           (setq q (assoc b (cdr (assoc a nb))))
           (>= (cadr q) -0.5)
           (< (caddr q) 0.8))
    1
    0))

;; move single parcels of the order O to a place where more numbers follow a
;; neighbour
(defun tf:ord-fix (o nb / go go2 n a b l r loss g bg pre best)
  (setq go T n 0)
  (while (and go (< n 20))
    (setq go nil
          n (1+ n))
    (foreach p o
      ;; what is lost when P is taken out: A P B -> A B
      (setq a nil
            l o)
      (while (/= (car l) p)
        (setq a (car l)
              l (cdr l)))
      (setq b (cadr l)
            loss (- (+ (tf:ord-step a p nb) (tf:ord-step p b nb)) (tf:ord-step a b nb))
            r (vl-remove p o)
            bg 0
            a nil
            pre nil
            l r
            go2 T)
      (while go2
        (setq b (car l)
              g (- (+ (tf:ord-step a p nb) (tf:ord-step p b nb)) (tf:ord-step a b nb) loss))
        (if (> g bg)
          (setq bg g
                best (append (reverse pre) (cons p l))))
        (if l
          (setq pre (cons b pre)
                a b
                l (cdr l))
          (setq go2 nil)))
      (if (> bg 0) (setq o best go T))))
  o)

;; the parcels PL (items of tf:plist) in numbering order
(defun tf:order (pl / rs nb i u l)
  (setq i 0)
  (foreach it pl
    (setq rs (cons (list i (tf:bb (cadr it)) (cadddr it) (cadr it) it) rs)
          l (cons (sqrt (caddr it)) l)
          i (1+ i)))
  (setq rs (reverse rs)
        u (max 0.1 (nth (/ i 2) (tf:pick l (vl-sort-i l '<))))
        nb (tf:ord-near rs))
  (apply 'append
    (mapcar '(lambda (g)
               (mapcar '(lambda (k) (nth 4 (assoc k rs)))
                       (tf:ord-fix (tf:ord-walk g nb u) nb)))
            (tf:ord-rows (tf:ord-groups rs nb)))))

;; numbers of the parcels that are not in PL, as integers
(defun tf:pno-others (pl / own ss i e no r)
  (foreach it pl (setq own (cons (cdr (assoc 5 (entget (car it)))) own)))
  (if (setq ss (ssget "_X" '((0 . "LWPOLYLINE") (-3 ("TAFNISH")))))
    (progn
      (setq i 0)
      (repeat (sslength ss)
        (setq e (ssname ss i)
              i (1+ i))
        (if (and (setq no (tf:pno-of e))
                 (setq no (tf:whole-int no))
                 (not (member (cdr (assoc 5 (entget e))) own)))
          (setq r (cons no r))))))
  r)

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
;; (the command TF does not ask: it numbers the selected parcels again from
;; 1 in the order of tf:order). The numbers of the parcels that are not
;; selected are never given again.
(defun tf:number-parcels (pl / mode any nl n new start no go sel it e us)
  (foreach it pl (if (tf:pno-of (car it)) (setq any T)))
  (if (not *tf:quiet*)
    (progn
      (initget "Auto Text Pick Keep")
      (setq mode (getkword
                   (strcat "\nParcel numbers [Auto order/Text already inside parcels/Pick one by one/Keep existing] <"
                           (if any "Keep" "Auto") ">: ")))))
  (if *tf:quiet* (setq mode "Auto"))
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
     (setq n start
           us (tf:pno-others pl))
     (foreach it (tf:order pl)
       (while (member n us) (setq n (1+ n)))
       (setq nl (cons (cons it (itoa n)) nl)
             n (1+ n)))
     (if us
       (princ (strcat "\n" (itoa (length us)) " number(s) of parcels that are not selected were not given again.")))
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

;; direction of the longest side of the outline PTS, readable
(defun tf:long-dir (pts / a m d r)
  (setq a (last pts) m 0.0 r 0.0)
  (foreach q pts
    (if (> (setq d (distance a q)) m)
      (setq m d r (angle a q)))
    (setq a q))
  (tf:readable r))

;; place the number and the area of one parcel; 1 = clear place found.
;; First level in the middle, then level at other places in the parcel, then
;; along its longest side (narrow parcels), then the same smaller, down to
;; half the size
(defun tf:place-parcel (it no / pts astr hn0 ha0 on han c0 cands hn ha w0 w hh bx done bad c dy
                                ang dirs n m)
  (setq pts (cadr it)
        astr (rtos (caddr it) 2 (fix (tf:get "DEC_AREA")))
        hn0 (tf:h "H_PNO")
        ha0 (tf:h "H_AREA")
        on (> (tf:get "AREA_ON") 0.5)
        han (cdr (assoc 5 (entget (car it))))
        w0 (tf:tw no hn0 (tf:col "PNO"))
        w0 (if on (max w0 (tf:tw astr ha0 (tf:col "AREA"))) w0)
        c0 (tf:inner pts)
        ang (tf:long-dir pts)
        dirs (if (< (abs (sin ang)) 0.05) '(0.0) (list 0.0 ang))
        cands (list c0))
  (foreach hf '(1.0 0.83 0.67 0.58 0.5)
    (setq hn (* hf hn0)
          ha (* hf ha0)
          w (* hf (+ w0 (* 0.3 hn0)))
          hh (if on (+ (* 1.3 hn) (* 1.4 ha)) (* 1.3 hn)))
    (foreach a dirs
      (foreach c cands
        (if (not done)
          (progn
            (setq bx (tf:box c a w hh))
            (if (tf:free bx) (setq done (list c hn ha bx a))))))
      ;; no room at the middle: look for other places inside the parcel
      (if (and (not done) (null (cdr cands)))
        (progn
          (setq cands (cons c0 (tf:head (tf:samples pts) 40)))
          (foreach c (cdr cands)
            (if (not done)
              (progn
                (setq bx (tf:box c a w hh))
                (if (tf:free bx) (setq done (list c hn ha bx a))))))))))
  ;; no clear place: two thirds of the size, where it touches the least
  (if (not done)
    (progn
      (setq hn (* 0.67 hn0)
            ha (* 0.67 ha0)
            w (* 0.67 (+ w0 (* 0.3 hn0)))
            hh (if on (+ (* 1.3 hn) (* 1.4 ha)) (* 1.3 hn))
            bad T)
      (foreach c cands
        (setq bx (tf:box c 0.0 w hh)
              n (tf:hits bx nil))
        (if (or (null m) (< n m)) (setq m n done (list c hn ha bx 0.0))))))
  (setq c (car done)
        hn (cadr done)
        ha (caddr done)
        ang (nth 4 done))
  (if on
    (progn
      ;; distances of the two texts from the middle, square to the direction
      (setq dy (* 0.5 (+ hn (* 1.4 ha))))
      (tf:text (polar c (+ ang (/ pi 2.0)) (- dy (* 0.5 hn))) hn no ang
               (tf:lay "PNO") 1 (tf:col "PNO") (strcat "G-PNO:" han))
      (tf:text (polar c (- ang (/ pi 2.0)) (- dy (* 0.5 ha))) ha astr ang
               (tf:lay "AREA") 1 (tf:col "AREA") (strcat "G-AREA:" han)))
    (tf:text c hn no ang (tf:lay "PNO") 1 (tf:col "PNO") (strcat "G-PNO:" han)))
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
;; heights from its side, a little past its end on a short side; the chord and offset of a curved side carry the
;; key of that side. Returns the number erased.
(defun tf:erase-dists (segs / ss i e d c r n k keys p)
  (setq n 0)
  (tf:grid-init (tf:mm 8.0))
  (tf:reg-segs segs)
  (foreach s segs
    (setq keys (tf:bk-add keys (cadddr s))))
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
           (if (and (setq p (tf:tag-pt k)) (tf:bk-find keys p 0.03))
             (progn (entdel e) (setq n (1+ n)))))
          ((= k "G-DIST")
           (setq d (entget e))
           (if (= (cdr (assoc 0 d)) "TEXT")
             (progn
               (setq c (cdr (assoc 11 d))
                     r (* 5.5 (cdr (assoc 40 d))))
               (if (not (tf:free (tf:rect (- (car c) r) (- (cadr c) r)
                                          (+ (car c) r) (+ (cadr c) r))))
                 (progn (entdel e) (setq n (1+ n)))))))))))
  n)

;; write STR next to the point PM, along the angle A. OFFS = distances from
;; the line in text heights, SIDES = the side tried first and the other one
;; (1.0 = left of A), SL0 = length the text may slide along. When there is no
;; clear place the text goes where it touches the least.
;; 1 = clear place found
(defun tf:put-dist (pm a str h0 offs sides sl0 lay col kind / h w0 w sl c bx done best k n fs)
  (setq w0 (tf:tw str h0 col))
  (foreach hf '(1.0 0.85 0.75 0.65 0.55)
    (if (not done)
      (progn
        (setq h (* hf h0)
              w (* hf w0)
              ;; on a short side the text may pass the ends of the side a little
              sl (max (* 0.8 w) (- sl0 w))
              fs (if (> sl0 0.0) '(0.0 0.25 -0.25 0.5 -0.5) '(0.0)))
        ;; next to the line first, then farther away; middle of the side first,
        ;; then slid along it; both sides of the line
        (foreach off offs
          (foreach f fs
            (foreach sd sides
              (if (not done)
                (progn
                  (setq c (polar (polar pm a (* f sl)) (+ a (/ pi 2.0)) (* sd off h))
                        bx (tf:box c a (+ w (* 0.2 h)) (* 1.2 h)))
                  (if (tf:free bx) (setq done (list c h bx)))))))))))
  (if (not done)
    (progn
      (setq h (* 0.75 h0)
            w (* 0.75 w0)
            sl (max (* 0.8 w) (- sl0 w)))
      (foreach off offs
        (foreach f fs
          (foreach sd sides
            (setq c (polar (polar pm a (* f sl)) (+ a (/ pi 2.0)) (* sd off h))
                  bx (tf:box c a (+ w (* 0.2 h)) (* 1.2 h))
                  n (tf:hits bx nil))
            (if (or (null k) (< n k)) (setq k n best (list c h bx))))))))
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
  (setq n (tf:put-dist cm a (rtos c 2 dec) h0 '(0.9 1.5 2.2 2.8 3.5 4.2 5.0)
                       (list sd (- sd)) 0.0 lay col kind))
  (if (>= sag (tf:get "MIN_DIST"))
    (tf:put-dist cm a (rtos sag 2 dec) h0 '(2.2 2.8 3.5 4.2 5.0 1.5 0.9)
                 (list sd (- sd)) 0.0 lay col kind))
  n)

;; place the length of one side; 1 = clear place found
(defun tf:place-dist (s h0 dec lay col)
  (if (and (tf:arc-p s) (> (distance (car s) (cadr s)) 0.005))
    (tf:place-arc s h0 dec lay col)
    (tf:put-dist (cadddr s) (tf:readable (angle (car s) (cadr s)))
                 (rtos (caddr s) 2 dec) h0 '(0.9 1.5 2.2 2.8 3.5 4.2 5.0) '(1.0 -1.0)
                 (if (tf:arc-p s) 0.0 (caddr s)) lay col "G-DIST")))

;; the lengths that are already written by hand on the layer of the side
;; lengths near the box BB: ((string (x y) ...) ...)
(defun tf:hand-dists (bb / l r q s)
  (setq l (strcase (cadr (assoc "DIST" *tf:layers*))))
  (foreach w (tf:bld-texts bb)
    (if (= (strcase (caddr w)) l)
      (setq s (tf:plain-text (cadr w))
            r (if (setq q (assoc s r))
                (subst (cons s (cons (car w) (cdr q))) q r)
                (cons (list s (car w)) r)))))
  r)

;; the text of the list HL (tf:hand-dists) that gives the length of the side
;; S: the same number, not farther than 2.5 heights H from the side (from
;; the chord of a curved side); returns (string x y) or nil
(defun tf:hand-dist (s h dec hl / k d m best)
  (setq k (rtos (if (tf:arc-p s) (distance (car s) (cadr s)) (caddr s)) 2 dec)
        m (* 2.5 h))
  (foreach p (cdr (assoc k hl))
    (if (<= (setq d (tf:pseg p (car s) (cadr s))) m)
      (setq m d best (cons k p))))
  best)

;; a length that is already written by hand stays and is not written again;
;; every such text counts for one side only
(defun tf:label-dists (segs / h dec lay col mn n nh hl w q)
  (princ "\nSide lengths ...")
  (setq h (tf:h "H_DIST")
        dec (fix (tf:get "DEC_DIST"))
        lay (tf:lay "DIST")
        col (tf:col "DIST")
        mn (tf:get "MIN_DIST")
        n 0
        nh 0
        hl (tf:hand-dists (tf:segbb segs)))
  ;; the shortest sides first: they have the fewest free places
  (foreach s (vl-sort segs '(lambda (a b) (< (caddr a) (caddr b))))
    (if (>= (caddr s) mn)
      (if (setq w (tf:hand-dist s h dec hl))
        (setq q (assoc (car w) hl)
              hl (subst (cons (car q) (vl-remove (cdr w) (cdr q))) q hl)
              nh (1+ nh))
        (progn
          (tf:place-dist s h dec lay col)
          (setq n (1+ n))))))
  (princ (strcat " " (itoa n) " length(s) written."))
  (if (> nh 0)
    (princ (strcat "\n" (itoa nh) " length(s) were already written by hand and stay as they are."))))

(defun c:TFDIST (/ ss segs)
  (tf:begin)
  (princ "\nSelect parcel boundaries (polylines): ")
  (if (setq ss (tf:sel-parcels))
    (progn
      (tf:find-corners ss)
      (setq segs (tf:sides ss))
      (if (> (tf:erase-dists segs) 0)
        (princ "\nThe lengths written before on these sides were replaced."))
      (tf:obst segs)
      (tf:label-dists segs)
      (tf:report)))
  (tf:end))

;;; ===========================================================================
;;;  corner points
;;; ===========================================================================

;; numbered points already in the drawing: list of (no x y ename), sorted by
;; number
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
                r (cons (list (substr k 3) (car c) (cadr c) e) r))))))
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

;; all the survey points of the drawing without a word on the screen: list of
;; (x y no ename source), no = nil for a block without a number; the points
;; of TFPICKNO when there are some
(defun tf:survey-all (/ ss)
  (cond
    (*tf:survey-picked*)
    ((setq ss (ssget "_X" '((0 . "INSERT") (410 . "Model"))))
     (tf:survey-uniq (tf:survey-read ss nil)))))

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
(defun tf:survey (/ r na ni nn bad msg)
  (if *tf:survey-picked*
    *tf:survey-picked*
    (progn
      ;; tf:find-corners has read them already
      (setq r (if *tf:svall* *tf:svall* (tf:survey-all))
            na 0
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

;;; ===========================================================================
;;;  used corner points
;;;
;;;  A vertex of a selected parcel is a USED point (it gets a circle and a
;;;  number, and the sides end on it) when the outline turns there, when it
;;;  is an end of a curved side, when a survey point lies on it, or when it
;;;  is a corner of another parcel or the end of another boundary line.
;;;  Every other vertex lies on a straight side: it gets nothing and the side
;;;  runs through it as one line with one length. "Straight" means not
;;;  farther than STR_TOL metres from the line between the used points.
;;;  Points closer than 0.03 m to each other are the same point.
;;; ===========================================================================

;; points sorted in columns 5 m wide, so a point is compared only with the
;; ones near it: list of (column point ...); every point is a list (x y ...)
(defun tf:bk-add (bk p / a b r)
  (setq a (fix (/ (- (car p) 0.06) 5.0))
        b (fix (/ (+ (car p) 0.06) 5.0)))
  (foreach i (if (= a b) (list a) (list a b))
    (setq bk (if (setq r (assoc i bk))
               (subst (cons i (cons p (cdr r))) r bk)
               (cons (list i p) bk))))
  bk)

(defun tf:bk-make (pts / bk)
  (foreach p pts (setq bk (tf:bk-add bk p)))
  bk)

;; a point of the columns BK within TOL (0.06 at most) of P, or nil
(defun tf:bk-find (bk p tol)
  (vl-some '(lambda (q)
              (if (and (<= (abs (- (car q) (car p))) tol)
                       (<= (abs (- (cadr q) (cadr p))) tol))
                q))
           (cdr (assoc (fix (/ (car p) 5.0)) bk))))

;; vertices of the polyline E with their bulges: (closed (x y bulge) ...).
;; A last vertex on the first one is dropped and the polyline counts as
;; closed. Vertex number J starts the side with the curve parameter J.
(defun tf:pl-vb (e / r cl)
  (foreach d (entget e)
    (cond
      ((= (car d) 10) (setq r (cons (list (cadr d) (caddr d) 0.0) r)))
      ((and r (= (car d) 42))
       (setq r (cons (list (car (car r)) (cadr (car r)) (cdr d)) (cdr r))))))
  (setq r (reverse r)
        cl (vlax-curve-isClosed e))
  (if (and (cddr r) (equal (tf:2d (car r)) (tf:2d (last r)) 1e-3))
    (setq r (reverse (cdr (reverse r)))
          cl T))
  (cons cl r))

;; vertices of the run VL (from one used point to the next) that are farther
;; than TOL from the straight line: the farthest one first, then both parts
(defun tf:bends (vl tol / a b d m best rest pre)
  (if (cddr vl)
    (progn
      (setq a (car vl)
            b (last vl)
            m tol)
      (foreach p (cdr vl)
        (setq d (tf:pseg p a b))
        (if (> d m) (setq m d best p)))
      (if best
        (progn
          (setq rest vl)
          (while (not (eq (car rest) best))
            (setq pre (cons (car rest) pre)
                  rest (cdr rest)))
          (append (tf:bends (reverse (cons best pre)) tol)
                  (list best)
                  (tf:bends rest tol)))))))

;; the points of LST, between A and B, without the ones that lie on the
;; straight line between their two neighbours (tf:bends can start with a
;; vertex in the middle of a side when the side is parallel to A-B)
(defun tf:no-flat (a lst b tol / r)
  (while lst
    (if (> (tf:pseg (car lst) a (if (cdr lst) (cadr lst) b)) tol)
      (setq a (car lst)
            r (cons a r)))
    (setq lst (cdr lst)))
  (reverse r))

;; the list VS turned so that it starts with its element ST
(defun tf:turn (vs st / pre)
  (while (not (eq (car vs) st))
    (setq pre (cons (car vs) pre)
          vs (cdr vs)))
  (append vs (reverse pre)))

;; the corners (x y) of the outline VB = (closed (x y bulge) ...): the ends
;; of the curved sides, the points of the columns FBK, the ends of an open
;; polyline, and the vertices that are not on a straight side
(defun tf:corners (vb fbk tol / vs pb r st c d m run out)
  (setq vs (cdr vb)
        pb (if (and (car vb) vs) (caddr (last vs)) 0.0))
  (foreach v vs
    (setq r (cons (list (car v) (cadr v)
                        (if (or (> (abs (caddr v)) 1e-6)
                                (> (abs pb) 1e-6)
                                (tf:bk-find fbk v 0.03))
                          T))
                  r)
          pb (caddr v)))
  (setq vs (reverse r))
  (cond
    ((null (cddr vs)) (mapcar 'tf:2d vs))
    (T
     (if (car vb)
       (progn
         (setq st (vl-some '(lambda (v) (if (caddr v) v)) vs))
         ;; nothing fixed: the vertex farthest from the middle is a corner
         (if (null st)
           (progn
             (setq c (tf:centroid vs)
                   m -1.0)
             (foreach v vs
               (setq d (distance c (tf:2d v)))
               (if (> d m) (setq m d st v)))))
         (setq vs (tf:turn vs st)
               vs (append vs (list (list (car st) (cadr st) T))))))
     (setq vs (mapcar '(lambda (v) (list (car v) (cadr v) (caddr v))) vs)
           st (car vs)
           run (list (tf:2d st))
           out (list (tf:2d st))
           d (last vs))
     (foreach v (cdr vs)
       (setq run (cons (tf:2d v) run))
       (if (or (caddr v) (eq v d))
         (progn
           (foreach p (tf:no-flat (last run) (tf:bends (reverse run) tol) (tf:2d v) tol)
             (setq out (cons p out)))
           (setq out (cons (tf:2d v) out)
                 run (list (tf:2d v))))))
     (if (car vb) (setq out (cdr out)))
     (reverse out))))

;; T when the boxes A and B = (minx miny maxx maxy) touch, B widened by M
(defun tf:bb-touch (a b m)
  (and (<= (car a) (+ (caddr b) m)) (>= (caddr a) (- (car b) m))
       (<= (cadr a) (+ (cadddr b) m)) (>= (cadddr a) (- (cadr b) m))))

(defun tf:in-bb (p b m)
  (and (>= (car p) (- (car b) m)) (<= (car p) (+ (caddr b) m))
       (>= (cadr p) (- (cadr b) m)) (<= (cadr p) (+ (cadddr b) m))))

;; what lies next to the selection SS (box BB) and is not selected:
;; (parcels lines). parcels = vertex lists (closed (x y bulge) ...) of the
;; closed polylines on the layers of the selected parcels, and of the parcels
;; numbered by TAFNISH on any layer; lines = (first-end last-end) of the open
;; lines on the boundary layer. What TAFNISH drew is not read.
(defun tf:around (ss bb / own lays d i e k la sx vb cl op bl)
  (setq i 0
        bl (strcase (cadr (assoc "PARCEL" *tf:layers*))))
  (repeat (sslength ss)
    (setq d (entget (ssname ss i))
          i (1+ i)
          own (cons (cdr (assoc 5 d)) own)
          la (strcase (cdr (assoc 8 d))))
    (if (not (member la lays)) (setq lays (cons la lays))))
  (if (setq sx (ssget "_X" '((0 . "LWPOLYLINE,LINE") (410 . "Model"))))
    (progn
      (setq i 0)
      (repeat (sslength sx)
        (setq e (ssname sx i)
              i (1+ i)
              d (entget e)
              k (tf:xdget e)
              la (strcase (cdr (assoc 8 d))))
        (cond
          ((and k (not (wcmatch k "P:*"))))
          ((not (or k (= la bl) (member la lays))))
          ((member (cdr (assoc 5 d)) own))
          ((= (cdr (assoc 0 d)) "LINE")
           (if (= la bl)
             (setq op (cons (list (tf:2d (cdr (assoc 10 d))) (tf:2d (cdr (assoc 11 d)))) op))))
          (T
           (setq vb (tf:pl-vb e))
           (if (and (cdr vb) (tf:bb-touch (tf:bb (cdr vb)) bb 1.0))
             (if (car vb)
               (setq cl (cons vb cl))
               (if (= la bl)
                 (setq op (cons (list (tf:2d (cadr vb)) (tf:2d (last vb))) op))))))))))
  (list cl op))

;; decide the used points of the selection SS. Sets
;;   *tf:used*   the used points, list of (x y)
;;   *tf:usedbk* the same in columns
;;   *tf:nstr*   number of vertices left out because they are on a straight side
;;   *tf:nbbk*   vertices of the parcels that are not selected, in columns
;;   *tf:svall*  the survey points (x y no), no = nil for one without a number
(defun tf:find-corners (ss / i bb vbs ar tol sbk obk kbk sk u ubk v a b f)
  (setq tol (tf:get "STR_TOL")
        i 0)
  (repeat (sslength ss)
    (setq v (tf:pl-vb (ssname ss i))
          i (1+ i))
    (if (cdr v) (setq vbs (cons v vbs))))
  (setq vbs (reverse vbs)
        bb (tf:bb (apply 'append (mapcar 'cdr vbs)))
        ar (tf:around ss bb)
        *tf:svall* (tf:survey-all)
        *tf:nbbk* (tf:bk-make (apply 'append (mapcar 'cdr (car ar)))))
  ;; fixed points: the survey points, and the numbered points of an earlier
  ;; run that also belong to a parcel that is not selected
  (foreach s *tf:svall*
    (if (tf:in-bb s bb 1.0) (setq sbk (tf:bk-add sbk s))))
  (foreach q (tf:points-read)
    (if (and (tf:in-bb (cdr q) bb 1.0) (tf:bk-find *tf:nbbk* (cdr q) 0.03))
      (setq sbk (tf:bk-add sbk (cdr q)))))
  ;; the corners of all the parcels, selected or next to the selection
  (foreach vb (append vbs (car ar))
    (foreach p (tf:corners vb sbk tol)
      (if (not (tf:bk-find kbk p 1e-6)) (setq kbk (tf:bk-add kbk p)))))
  ;; a boundary line that ends on the vertex
  (foreach l (cadr ar)
    (setq obk (tf:bk-add obk (list (car (car l)) (cadr (car l)) (cadr l)))
          obk (tf:bk-add obk (list (car (cadr l)) (cadr (cadr l)) (car l)))))
  (setq *tf:nstr* 0)
  (foreach vb vbs
    (setq a (last vb)
          f (cadr vb))
    (while (cdr vb)
      (setq v (cadr vb)
            b (if (caddr vb) (caddr vb) f))
      (if (not (tf:bk-find ubk v 0.03))
        (if (or (tf:bk-find kbk v 0.03)
                (and (setq i (tf:bk-find obk v 0.03))
                     (> (min (tf:off-line (caddr i) v a) (tf:off-line (caddr i) v b)) 0.1)))
          (setq ubk (tf:bk-add ubk (tf:2d v))
                u (cons (tf:2d v) u))
          (if (not (tf:bk-find sk v 0.03))
            (setq sk (tf:bk-add sk (tf:2d v))
                  *tf:nstr* (1+ *tf:nstr*)))))
      (setq a v
            vb (cdr vb))))
  (setq *tf:used* (reverse u)
        *tf:usedbk* ubk))

;; distance of the point P from the endless line through A and B
(defun tf:off-line (p a b / l)
  (if (< (setq l (distance (tf:2d a) (tf:2d b))) 1e-9)
    0.0
    (/ (abs (- (* (- (car b) (car a)) (- (cadr p) (cadr a)))
               (* (- (cadr b) (cadr a)) (- (car p) (car a)))))
       l)))

;; the used points strictly between P and Q on the straight side P-Q, from
;; P to Q (a corner of another parcel on the side of this one)
(defun tf:between (p q tol / l c r u x1 x2)
  (setq l (distance p q)
        x1 (min (car p) (car q))
        x2 (max (car p) (car q))
        c (fix (/ (- x1 0.06) 5.0)))
  (if (> l 0.1)
    (while (<= c (fix (/ (+ x2 0.06) 5.0)))
      (foreach v (cdr (assoc c *tf:usedbk*))
        (if (and (>= (car v) (- x1 0.05)) (<= (car v) (+ x2 0.05))
                 (<= (tf:pseg v p q) tol)
                 (not (member v (mapcar 'cdr r)))
                 (> (setq u (distance p v)) 0.05)
                 (> (distance q v) 0.05))
          (setq r (cons (cons u v) r))))
      (setq c (1+ c))))
  (mapcar 'cdr (vl-sort r '(lambda (a b) (< (car a) (car b))))))

;; the sides of the polylines SS between the used points, in the form of
;; tf:segs: (p q length midpoint ename index). A straight side with vertices
;; that are not used is one side. A side shared by two parcels is taken once.
;; tf:find-corners must have run for the same selection.
(defun tf:sides (ss / i e vb vs st j a b tol r mbk pm d1 d2 add)
  (setq tol (max 0.03 (tf:get "STR_TOL"))
        i 0)
  (repeat (sslength ss)
    (setq e (ssname ss i)
          i (1+ i)
          vb (tf:pl-vb e)
          vs nil
          j 0)
    ;; (x y bulge index used)
    (foreach v (cdr vb)
      (setq vs (cons (list (car v) (cadr v) (caddr v) j
                           (if (tf:bk-find *tf:usedbk* v 0.03) T))
                     vs)
            j (1+ j)))
    (setq vs (reverse vs))
    (if (and (car vb) vs)
      (progn
        (setq st (vl-some '(lambda (v) (if (nth 4 v) v)) vs))
        (if (null st) (setq st (car vs)))
        (setq vs (tf:turn vs st)
              vs (append vs (list (list (car st) (cadr st) 0.0 -1 T))))))
    (setq a (car vs))
    (foreach b (cdr vs)
      (if (or (nth 4 b) (> (abs (caddr a)) 1e-6))
        (progn
          (setq add nil)
          (if (> (abs (caddr a)) 1e-6)
            (progn
              (setq d1 (vlax-curve-getDistAtParam e (cadddr a))
                    d2 (vlax-curve-getDistAtParam e (1+ (cadddr a)))
                    pm (vlax-curve-getPointAtDist e (/ (+ d1 d2) 2.0))
                    add (list (list (tf:2d a) (tf:2d b) (- d2 d1) (tf:2d pm) e (cadddr a)))))
            (progn
              (setq st (tf:2d a))
              (foreach c (append (tf:between (tf:2d a) (tf:2d b) tol) (list (tf:2d b)))
                (setq add (cons (list st c (distance st c)
                                      (list (/ (+ (car st) (car c)) 2.0)
                                            (/ (+ (cadr st) (cadr c)) 2.0))
                                      e (cadddr a))
                                add)
                      st c))
              (setq add (reverse add))))
          (foreach s add
            (if (> (caddr s) 0.005)
              (progn
                (setq pm (tf:bk-find mbk (cadddr s) 0.04))
                (if (not (and pm (< (abs (- (caddr pm) (caddr s))) 0.1)))
                  (setq mbk (tf:bk-add mbk (list (car (cadddr s)) (cadr (cadddr s)) (caddr s)))
                        r (cons s r))))))
          (setq a b)))))
  (reverse r))

;; whole number of the string S as an integer; nil when S is not a whole
;; number ("P41") or is too long for an integer
(defun tf:whole-int (s)
  (if (and (tf:whole-p s) (< (strlen s) 10)) (atoi s)))

;; decide the numbers of the used corner points of the selection
;; (tf:find-corners must have run). Returns (keep new dead):
;;   keep = ((point number) ...) corners whose circle of an earlier run is right
;;   new  = ((point number) ...) corners that need a circle and a number
;;   dead = ((number x y ename) ...) circles of an earlier run to erase
;; A corner within 0.03 m of a survey point takes its number. The other
;; corners keep the number they have, or take the free numbers between the
;; numbers in use, from the smallest upward: 300 and 305 in use give 301 302
;; 303 304, then the free numbers of the next gap; when all the gaps are
;; filled the numbers continue after the largest one. Numbers below the
;; smallest number in use are not filled; when no number is in use the
;; numbers start at 1. No number is given twice.
;; Numbers in use: all the survey numbers (of the drawing, or of the TFPICKNO
;; selection), a corner on them or not: a survey number without a corner
;; stays reserved, it is not drawn and not given to another point; and the
;; numbers of the points that are not selected. Only whole numbers count
;; ("P41" is ignored). With the answer Sequential the survey numbers are not
;; used and the gaps are those of the numbers already on the sheet.
;; A circle of an earlier run inside the box of the selection that no longer
;; lies on a used corner, nor on a vertex of a parcel that is not selected,
;; is dead.
;; (the command TF does not ask: survey numbers when found, north to south)
(defun tf:number-points (ss / bb i all obk out dead sv sbk svn mode ord o s no k us hi n
                            taken keep new rest ns ng na nd nf nx hit)
  (setq i 0)
  (repeat (sslength ss)
    (setq all (append (cdr (tf:pl-vb (ssname ss i))) all)
          i (1+ i)))
  (setq bb (tf:bb all)
        all *tf:used*
        ns 0 ng 0 na 0 nd 0 nf 0 nx 0)
  ;; the circles of earlier runs: on a used corner, not selected, or dead
  (foreach q (tf:points-read)
    (setq o (list (cadr q) (caddr q) q))
    (cond
      ((tf:bk-find *tf:usedbk* o 0.03)
       (if (tf:bk-find obk o 0.03)
         (setq dead (cons q dead))
         (setq obk (tf:bk-add obk o))))
      ((or (not (tf:in-bb o bb 0.5)) (tf:bk-find *tf:nbbk* o 0.03))
       (setq out (cons (car q) out)))
      (T (setq dead (cons q dead)
               nd (1+ nd)))))
  (setq all (mapcar '(lambda (p) (list p (caddr (tf:bk-find obk p 0.03)))) all)
        nf (length (vl-remove-if 'cadr all)))
  (princ (strcat "\n" (itoa (length all)) " used corner point(s), "
                 (itoa nf) " without a circle."))
  (setq sv (vl-remove-if '(lambda (s) (null (caddr s))) (tf:survey)))
  (if (and sv (> nf 0) (not *tf:quiet*))
    (progn
      (initget "Survey Sequential")
      (setq mode (getkword "\nPoint numbers [Survey point numbers/Sequential] <Survey>: "))
      (if (= mode "Sequential") (setq sv nil))))
  (if (and (> nf 0) (not *tf:quiet*))
    (progn
      (initget "S N")
      (setq ord (getkword "\nOrder of the new numbers [S = as selected / N = north to south] <N>: "))))
  (if (/= ord "S")
    (setq all
      (tf:pick all
        (vl-sort-i all
          '(lambda (a b)
             (if (equal (cadr (car a)) (cadr (car b)) 0.005)
               (< (car (car a)) (car (car b)))
               (> (cadr (car a)) (cadr (car b)))))))))
  (setq sbk (tf:bk-make sv)
        svn (mapcar 'caddr sv))
  ;; first the corners on a survey point
  (foreach x all
    (setq s (tf:bk-find sbk (car x) 0.03)
          no (caddr s))
    (cond
      ((and no (not (member no taken)) (not (member no out)))
       (setq taken (cons no taken)
             ns (1+ ns)
             hit (cons (list (car x) (cadr x) no) hit)))
      (T
       (if no (setq nx (1+ nx)))
       (setq rest (cons x rest)))))
  ;; then the corners whose old number is still free
  (setq all (reverse rest)
        rest nil)
  (foreach x all
    (setq no (car (cadr x)))
    (if (and no (not (member no taken)) (not (member no out)) (not (member no svn)))
      (setq taken (cons no taken)
            hit (cons (list (car x) (cadr x) no) hit))
      (setq rest (cons x rest))))
  ;; US = numbers in use, ascending; N = the number given last. The numbers
  ;; of US up to N are dropped as N grows, so no number is given twice and
  ;; none in use is given
  (foreach q (append taken out svn)
    (if (setq k (tf:whole-int q)) (setq us (cons k us))))
  (setq us (vl-sort us '<)
        n 0)
  (if us
    (setq n (car us)
          hi (last us)))
  (foreach x (reverse rest)
    (setq n (1+ n))
    (while (and us (<= (car us) n))
      (if (= (car us) n) (setq n (1+ n)))
      (setq us (cdr us)))
    (if (and hi (< n hi)) (setq ng (1+ ng)) (setq na (1+ na)))
    (setq hit (cons (list (car x) (cadr x) (itoa n)) hit)))
  (foreach x hit
    (cond
      ((null (cadr x)) (setq new (cons (list (car x) (caddr x)) new)))
      ((= (car (cadr x)) (caddr x)) (setq keep (cons (list (car x) (caddr x) (cadr x)) keep)))
      (T (setq new (cons (list (car x) (caddr x)) new)
               dead (cons (cadr x) dead)))))
  (setq n 0
        k nil)
  (foreach q svn
    (if (not (or (member q taken) (member q out) (member q k)))
      (setq n (1+ n)
            k (cons q k))))
  (princ (strcat "\nPoints: " (itoa ns) " corner(s) with a survey number, "
                 (itoa ng) " new free number(s) between the numbers in use, "
                 (itoa na)
                 (if hi " new number(s) after the largest one, " " new number(s) from 1, ")
                 (itoa (- (length *tf:used*) ns ng na)) " kept their number."
                 "\n" (itoa *tf:nstr*) " vertex(es) on a straight side left out, "
                 (itoa n) " survey number(s) without a corner kept reserved, "
                 (itoa nd) " old circle(s) without a corner erased."))
  (if (> nx 0)
    (princ (strcat "\n" (itoa nx) " corner(s) lie on a survey point whose number is already used by another point; they got a free number.")))
  (if (and sv (= ns 0))
    (princ "\nNo corner point lies on a survey point block (tolerance 0.03 m)."))
  (list keep new dead))

;; erase the point circles LST = ((number x y ename) ...) and the number text
;; that belongs to each: the same number, not farther than 20 text heights
(defun tf:erase-points (lst / ss i e k d c no)
  (if lst
    (progn
      (foreach q lst (entdel (cadddr q)))
      (if (setq ss (ssget "_X" '((0 . "TEXT") (-3 ("TAFNISH")))))
        (progn
          (setq i 0)
          (repeat (sslength ss)
            (setq e (ssname ss i)
                  i (1+ i)
                  k (tf:xdget e))
            (if (and k (wcmatch k "G-PTNO:*"))
              (progn
                (setq d (entget e)
                      c (tf:2d (cdr (assoc 11 d)))
                      no (substr k 8))
                (if (vl-some '(lambda (q)
                                (and (= (car q) no)
                                     (<= (distance c (list (cadr q) (caddr q)))
                                         (* 20.0 (cdr (assoc 40 d))))))
                             lst)
                  (entdel e))))))))))

;; place one point number; 1 = clear place found
(defun tf:place-pt (p str r h0 lay col / h w0 w g d0 c bx done best k n)
  (setq w0 (tf:tw str h0 col))
  (foreach hf '(1.0 0.85 0.75 0.65)
    (if (not done)
      (progn
        (setq h (* hf h0)
              w (* hf w0)
              g (* 0.3 h))
        (foreach rf '(1.0 1.7 2.5 3.5 4.5 5.7 7.0)
          (foreach s '((1 1) (-1 1) (1 -1) (-1 -1) (1 0) (-1 0) (0 1) (0 -1))
            (if (not done)
              (progn
                (setq d0 (* rf (+ g (if (and (/= (car s) 0) (/= (cadr s) 0)) (* 0.85 r) r)))
                      c (list (+ (car p) (* (car s) (+ d0 (* 0.5 w))))
                              (+ (cadr p) (* (cadr s) (+ d0 (* 0.5 h)))))
                      bx (tf:box c 0.0 (+ w (* 0.15 h)) (* 1.15 h)))
                (if (tf:free bx)
                  (setq done (list c h bx))
                  ;; the place next to the circle that touches the least
                  (if (= rf 1.0)
                    (progn
                      (setq n (tf:hits bx nil))
                      (if (or (null k) (< n k)) (setq k n best (list c h bx)))))))))))))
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
    (tf:reg (tf:oct p r)))
  (foreach x lst
    (tf:place-pt (car x) (cadr x) r h lay2 col2))
  (princ (strcat " " (itoa (length lst)) " point(s) numbered.")))

(defun c:TFPTS (/ ss np)
  (tf:begin)
  (princ "\nSelect parcel boundaries (polylines): ")
  (if (setq ss (tf:sel-parcels))
    (progn
      (tf:find-corners ss)
      (setq np (tf:number-points ss))
      (tf:erase-points (caddr np))
      (if (cadr np)
        (progn
          (tf:obst (tf:sides ss))
          (tf:make-points (cadr np))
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

;; erase the boundary lines drawn before on the sides SEGS of the selection SS
;; (and the single sides made by older TFDASH runs), and the ones inside the
;; box of the selection that lie on no parcel any more. Returns the middle
;; points of the dashed ones
(defun tf:erase-links (ss segs / sx i e k m a b bb nb dk)
  ;; the register holds the selected sides and nothing else
  (tf:grid-init (tf:mm 8.0))
  (tf:reg-segs segs)
  (setq bb (tf:segbb segs)
        nb (mapcar '(lambda (vb) (tf:vs-pts (cdr vb) T)) (car (tf:around ss bb))))
  (if (setq sx (ssget "_X" '((0 . "LWPOLYLINE") (-3 ("TAFNISH")))))
    (progn
      (setq i 0)
      (repeat (sslength sx)
        (setq e (ssname sx i)
              i (1+ i)
              k (tf:xdget e))
        (if (member k '("G-LINK" "B-SIDE"))
          (progn
            (setq m (tf:2d (vlax-curve-getPointAtParam e 0.5))
                  a (tf:2d (vlax-curve-getStartPoint e))
                  b (tf:2d (vlax-curve-getEndPoint e)))
            (if (or (and (tf:on-reg m) (tf:on-reg a) (tf:on-reg b))
                    ;; the register holds a curved side as chords only
                    (vl-some '(lambda (s)
                                (and (tf:arc-p s) (< (distance m (cadddr s)) 0.1)))
                             segs)
                    (and (= k "G-LINK")
                         (tf:in-bb m bb 0.5)
                         (not (vl-some '(lambda (p)
                                          (and (tf:in-bb m (tf:bb p) 0.1)
                                               (< (tf:clear m p) 0.1)))
                                       nb))))
              (progn
                (setq k (cdr (assoc 6 (entget e))))
                (if (and k (= (strcase k) "DASHED"))
                  (setq dk (cons m dk)))
                (entdel e))))))))
  dk)

;; T when the point P lies on a registered line (0.06 m)
(defun tf:on-reg (p)
  (not (tf:free (tf:rect (- (car p) 0.06) (- (cadr p) 0.06) (+ (car p) 0.06) (+ (cadr p) 0.06)))))

;; T when one of the points DK lies on the side S
(defun tf:dash-p (s dk)
  (vl-some '(lambda (m)
              (if (tf:arc-p s)
                (< (distance m (cadddr s)) 0.1)
                (< (tf:pseg m (car s) (cadr s)) 0.06)))
           dk))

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

;; draw the boundary lines of the sides SEGS; DK = middle points of the lines
;; that were dashed before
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
        (if (and (tf:dash-p s dk)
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
      (tf:find-corners ss)
      (setq segs (tf:sides ss))
      (tf:link-sides ss segs (tf:erase-links ss segs))))
  (tf:end))

;;; ===========================================================================
;;;  buildings and sheds (BRIX)
;;;
;;;  Read from the layers "Buildings" and "Stores-Brix-Well-Cave". A closed
;;;  polyline is a shape. Open lines are joined into closed shapes: ends that
;;;  meet, ends that meet the middle of another line, ends that stop on the
;;;  same point circle (the finished sheets cut the walls there), ends on two
;;;  neighbouring circles when the short wall between them is cut away, and
;;;  two loose ends not farther than BLD_GAP from each other.
;;;    building  shape on the layer Buildings: the words "building" and
;;;              "existing", hatch DOTS
;;;    shed      shape with the word "brix" or with a ZIGZAG hatch in it:
;;;              the word "brix", hatch ZIGZAG
;;;  A shape on the layer Stores-Brix-Well-Cave without such a word or hatch
;;;  may be a well, a store or a cave: it is only marked on TF-CHECK.
;;;  The press sign (an S across the wall, always at the same angle, 2.5 m
;;;  long at 1:1000) says that the building belongs to the parcel it stands
;;;  in: half of it lies in the building, half in the yard of the parcel.
;;;  A building that enters another parcel by more than BLD_TOL gets no sign
;;;  and is marked on TF-CHECK; one outside all parcels is only marked.
;;;  Words, hatches and signs that are already in the drawing are kept and not
;;;  written again. The lines of the drawing are never changed or erased; the
;;;  outline is drawn only when it was open or on the other layer.
;;; ===========================================================================

;; T when the string S holds the word W (\U+XXXX codes). The drawing may give
;; the word as codes or as real letters.
(defun tf:word-in (s w / f)
  (if (null (setq f (cdr (assoc w *tf:words*))))
    (progn
      (setq f (vl-catch-all-apply 'read (list (strcat "\"" w "\""))))
      (setq f (if (= (type f) 'STR) (list w f) (list w))
            *tf:words* (cons (cons w f) *tf:words*))))
  (vl-some '(lambda (x) (vl-string-search x s)) f))

;; N points on the way from P to Q (P not, Q not) of a side with the bulge B
(defun tf:arc-pts (p q b n / c h m a0 rr th cx i r)
  (setq c (distance (tf:2d p) (tf:2d q)))
  (if (and (> (abs b) 1e-6) (> c 1e-9))
    (progn
      (setq h (/ (* c (- 1.0 (* b b))) (* 4.0 b))
            m (list (/ (+ (car p) (car q)) 2.0) (/ (+ (cadr p) (cadr q)) 2.0))
            cx (list (- (car m) (* h (/ (- (cadr q) (cadr p)) c)))
                     (+ (cadr m) (* h (/ (- (car q) (car p)) c))))
            rr (distance cx (tf:2d p))
            a0 (angle cx (tf:2d p))
            th (* 4.0 (atan b))
            i 1)
      (repeat n
        (setq r (cons (polar cx (+ a0 (/ (* th i) (1+ n))) rr) r)
              i (1+ i)))
      (reverse r))))

;; the outline of the vertices VS = ((x y bulge) ...) as a point list
(defun tf:vs-pts (vs cl / a r)
  (setq a (car vs))
  (foreach v (append (cdr vs) (if cl (list (car vs))))
    (setq r (append (reverse (tf:arc-pts a v (caddr a) 5)) (cons (tf:2d a) r))
          a v))
  (if (not cl) (setq r (cons (tf:2d a) r)))
  (reverse r))

;; length along the vertices VS (curved sides: their points)
(defun tf:vs-len (vs / a s)
  (setq vs (tf:vs-pts vs nil)
        a (car vs)
        s 0.0)
  (foreach p (cdr vs)
    (setq s (+ s (distance a p))
          a p))
  s)

;; the vertices VS run backwards
(defun tf:vs-rev (vs / r b)
  (setq b 0.0)
  ;; the bulge of a side moves to its other end and changes its sign
  (while vs
    (setq r (cons (list (car (car vs)) (cadr (car vs)) (- b)) r)
          b (caddr (car vs))
          vs (cdr vs)))
  r)

;; the lines of the layer LAY near the box BB: ((closed (x y bulge) ...) ...).
;; Double lines count once; what TAFNISH drew is not read.
(defun tf:bld-lines (lay bb / ss i e d ty vb a r len mid keep k dup)
  (if (setq ss (ssget "_X" (list '(0 . "LWPOLYLINE,LINE,ARC") (cons 8 lay) '(410 . "Model"))))
    (progn
      (setq i 0)
      (repeat (sslength ss)
        (setq e (ssname ss i)
              i (1+ i)
              d (entget e)
              ty (cdr (assoc 0 d))
              vb (cond
                   ((tf:xdget e) nil)
                   ((= ty "LWPOLYLINE") (tf:pl-vb e))
                   ((= ty "LINE")
                    (list nil
                          (append (tf:2d (cdr (assoc 10 d))) '(0.0))
                          (append (tf:2d (cdr (assoc 11 d))) '(0.0))))
                   (T
                    (setq a (- (cdr (assoc 51 d)) (cdr (assoc 50 d)))
                          a (if (<= a 0.0) (+ a (* 2.0 pi)) a)
                          a (/ a 4.0))
                    (list nil
                          (append (tf:2d (vlax-curve-getStartPoint e))
                                  (list (/ (sin a) (cos a))))
                          (append (tf:2d (vlax-curve-getEndPoint e)) '(0.0))))))
        (if (and (cddr vb)
                 (tf:bb-touch (tf:bb (cdr vb)) bb 30.0)
                 (> (setq len (vlax-curve-getDistAtParam e (vlax-curve-getEndParam e))) 0.02))
          (setq mid (tf:2d (vlax-curve-getPointAtDist e (/ len 2.0)))
                r (cons (list len mid vb) r))))
      ;; doubles: the same length, the same middle or (closed) the same centre
      (setq r (tf:pick r (vl-sort-i r '(lambda (a b) (< (car a) (car b))))))
      (foreach x r
        (setq vb (caddr x)
              mid (if (car vb) (tf:centroid (cdr vb)) (cadr x))
              k keep
              dup nil)
        (while (and k (not dup) (< (- (car x) (car (car k))) 0.03))
          (if (and (eq (null (car vb)) (null (car (caddr (car k)))))
                   (< (distance mid (cadr (car k))) 0.05))
            (setq dup T))
          (setq k (cdr k)))
        (if (not dup) (setq keep (cons (list (car x) mid vb) keep))))
      (mapcar 'caddr (reverse keep)))))

;; place of the point P on the side A-B with the bulge BU: the part of the
;; side (0 .. 1) before it, or nil when P is farther than TOL from it
(defun tf:on-seg (p a b bu tol / l u h c cx rr th f)
  (setq a (tf:2d a)
        b (tf:2d b)
        p (tf:2d p)
        l (distance a b))
  (cond
    ((< l 1e-6) nil)
    ((< (abs bu) 1e-6)
     (setq u (/ (+ (* (- (car p) (car a)) (- (car b) (car a)))
                   (* (- (cadr p) (cadr a)) (- (cadr b) (cadr a))))
                (* l l)))
     (if (and (> u 0.0) (< u 1.0) (<= (tf:pseg p a b) tol)) u))
    (T
     (setq h (/ (* l (- 1.0 (* bu bu))) (* 4.0 bu))
           cx (list (- (/ (+ (car a) (car b)) 2.0) (* h (/ (- (cadr b) (cadr a)) l)))
                    (+ (/ (+ (cadr a) (cadr b)) 2.0) (* h (/ (- (car b) (car a)) l))))
           rr (distance cx a)
           th (* 4.0 (atan bu)))
     (if (<= (abs (- (distance cx p) rr)) tol)
       (progn
         (setq c (- (angle cx p) (angle cx a)))
         (if (> th 0.0)
           (while (< c 0.0) (setq c (+ c (* 2.0 pi))))
           (while (> c 0.0) (setq c (- c (* 2.0 pi)))))
         (setq f (/ c th))
         (if (and (> f 0.0) (< f 1.0)) f))))))

;; cut the open line VS at the ends PTS of other lines that lie on it
(defun tf:bld-cut (vs pts tol / bb near a b out cur cuts f f0 th w)
  (setq bb (tf:bb (tf:vs-pts vs nil)))
  (foreach p pts
    (if (and (tf:in-bb p bb tol)
             (> (distance (tf:2d p) (tf:2d (car vs))) tol)
             (> (distance (tf:2d p) (tf:2d (last vs))) tol))
      (setq near (cons (tf:2d p) near))))
  (if (null near)
    (list vs)
    (progn
      (setq a (car vs)
            cur (list a))
      (while (setq vs (cdr vs))
        (setq b (car vs)
              cuts nil
              f0 0.0
              th (atan (caddr a)))
        (foreach p near
          (if (and (> (distance p (tf:2d a)) tol)
                   (> (distance p (tf:2d b)) tol)
                   (setq f (tf:on-seg p a b (caddr a) tol))
                   (not (vl-some '(lambda (x) (< (distance p (cdr x)) tol)) cuts)))
            (setq cuts (cons (cons f p) cuts))))
        (foreach x (vl-sort cuts '(lambda (m n) (< (car m) (car n))))
          (setq f (* (- (car x) f0) th)
                f0 (car x)
                w (car cur)
                cur (cons (list (car w) (cadr w) (/ (sin f) (cos f))) (cdr cur))
                out (cons (reverse (cons (append (cdr x) '(0.0)) cur)) out)
                cur (list (append (cdr x) '(0.0)))))
        (setq f (* (- 1.0 f0) th)
              w (car cur)
              cur (cons b (cons (list (car w) (cadr w) (/ (sin f) (cos f))) (cdr cur))))
        ;; another line ends on this vertex
        (if (and (cdr vs)
                 (vl-some '(lambda (p) (<= (distance p (tf:2d b)) tol)) near))
          (setq out (cons (reverse cur) out)
                cur (list b)))
        (setq a b))
      (reverse (cons (reverse cur) out)))))

;; how many lines of ED = ((from to vertices) ...) end on every point:
;; list of (point . count)
(defun tf:bld-deg (ed / r x)
  (foreach e ed
    (foreach n (list (car e) (cadr e))
      (setq r (if (setq x (assoc n r))
                (subst (cons n (1+ (cdr x))) x r)
                (cons (cons n 1) r)))))
  r)

;; the point circles near BB: ((x y radius) ...); of two at the same place
;; the one that TAFNISH did not draw, so that every run gives the same shapes
(defun tf:bld-hubs (bb / ss i e d c r bk al)
  (if (setq ss (ssget "_X" (list '(0 . "CIRCLE,ARC") (cons 8 (tf:lay "PT")) '(410 . "Model"))))
    (progn
      (setq i 0)
      (repeat (sslength ss)
        (setq e (ssname ss i)
              i (1+ i)
              d (entget e)
              c (cdr (assoc 10 d)))
        (if (tf:in-bb c bb 1.0)
          (progn
            (setq c (list (car c) (cadr c) (cdr (assoc 40 d))))
            (if (tf:xdget e) (setq al (cons c al)) (setq r (cons c r))))))
      (setq al (append r al)
            r nil)
      (foreach c al
        (if (not (tf:bk-find bk c 0.03))
          (setq bk (tf:bk-add bk c)
                r (cons c r))))))
  r)

;; join the open lines OPN = ((x y bulge) ...) lists into closed shapes.
;; Returns (shapes loose): shapes = vertex lists (x y bulge), loose = a point
;; on every group of lines that did not give a closed shape
(defun tf:bld-join (opn bb / tol ends ed nd nn deg fr hubs c g q p k n ta tb x mid used
                            pr out he h tw a al best st run seen face shapes loose grp go b)
  (setq tol 0.05
        nn 0)
  (foreach vs opn (setq ends (cons (car vs) (cons (last vs) ends))))
  ;; the points where lines meet; ED = ((from to vertices) ...)
  (foreach vs opn
    (foreach w (tf:bld-cut vs ends tol)
      (setq p nil)
      (foreach v (list (car w) (last w))
        (if (setq q (tf:bk-find nd v tol))
          (setq p (cons (caddr q) p))
          (setq nd (tf:bk-add nd (list (car v) (cadr v) nn))
                p (cons nn p)
                nn (1+ nn))))
      (if (or (/= (car p) (cadr p)) (cddr w))
        (setq ed (cons (list (cadr p) (car p) w) ed)))))
  ;; loose ends: (point x y vertex-before bulge)
  (setq deg (tf:bld-deg ed))
  (foreach e ed
    (setq x (caddr e))
    (if (= 1 (cdr (assoc (car e) deg)))
      (setq fr (cons (list (car e) (car x) (cadr x) (caddr (car x))) fr)))
    (if (= 1 (cdr (assoc (cadr e) deg)))
      (setq x (tf:vs-rev x)
            fr (cons (list (cadr e) (car x) (cadr x) (caddr (car x))) fr))))
  ;; every loose end belongs to the point circle it fits best; the ends that
  ;; stop on the same circle are joined in its centre
  (setq hubs (tf:bld-hubs bb))
  (foreach f fr
    (setq b nil
          q (cadr f))
    (foreach c hubs
      (if (and (<= (abs (- (car q) (car c))) (+ (caddr c) 0.12))
               (< (setq k (abs (- (distance (tf:2d q) (tf:2d c)) (caddr c)))) 0.12)
               (or (null b) (< k (car b))))
        (setq b (cons k c))))
    (if b
      (setq he (if (setq x (assoc (cdr b) he))
                 (subst (cons (car x) (cons f (cdr x))) x he)
                 (cons (list (cdr b) f) he)))))
  (foreach w (reverse he)
    (setq c (car w)
          g (cdr w))
    (if (cdr g)
      (progn
        (foreach f g
          (setq ed (cons (list (car f) nn
                               (list (append (tf:2d (cadr f)) '(0.0)) (append (tf:2d c) '(0.0))))
                         ed)
                fr (vl-remove f fr)))
        (setq nn (1+ nn)))
      ;; one end alone on a circle: a short wall that begins here may be cut
      ;; away as a whole, up to the next circle
      (if g
        (setq fr (subst (append (car g) (list (append (tf:2d c) (list (caddr c))))) (car g) fr)))))
  ;; the other loose ends, the nearest two first
  (setq g fr)
  (while g
    (setq ta (car g)
          g (cdr g))
    (foreach f g
      (setq k (distance (tf:2d (cadr ta)) (tf:2d (cadr f)))
            a (nth 4 ta)
            b (nth 4 f))
      (cond
        ((<= k (tf:get "BLD_GAP")) (setq pr (cons (list k ta f) pr)))
        ((and a b
              (<= (- (setq k (distance (tf:2d a) (tf:2d b))) (caddr a) (caddr b))
                  (tf:get "BLD_GAP")))
         (setq pr (cons (list k ta f (list (append (tf:2d a) '(0.0)) (append (tf:2d b) '(0.0))))
                        pr))))))
  (foreach w (vl-sort pr '(lambda (m n) (< (car m) (car n))))
    (setq ta (cadr w)
          tb (caddr w))
    (if (not (or (member (car ta) used) (member (car tb) used)))
      (progn
        (setq used (cons (car ta) (cons (car tb) used))
              mid (cadddr w))
        ;; the corner that both straight walls point to
        (if (and (null mid)
                 (< (abs (cadddr ta)) 1e-6) (< (abs (cadddr tb)) 1e-6)
                 (setq x (inters (tf:2d (cadr ta)) (tf:2d (caddr ta))
                                 (tf:2d (cadr tb)) (tf:2d (caddr tb)) nil))
                 (<= (distance x (tf:2d (cadr ta))) (tf:get "BLD_GAP"))
                 (<= (distance x (tf:2d (cadr tb))) (tf:get "BLD_GAP")))
          (setq mid (list (append (tf:2d x) '(0.0)))))
        (setq ed (cons (list (car ta) (car tb)
                             (append (list (append (tf:2d (cadr ta)) '(0.0)))
                                     mid
                                     (list (append (tf:2d (cadr tb)) '(0.0)))))
                       ed)))))
  ;; lines that end nowhere belong to no shape
  (setq go T
        al ed)
  (while go
    (setq deg (tf:bld-deg ed)
          k (length ed)
          ed (vl-remove-if
               '(lambda (e) (or (= 1 (cdr (assoc (car e) deg))) (= 1 (cdr (assoc (cadr e) deg)))))
               ed)
          go (< (length ed) k)))
  (setq al (vl-remove-if '(lambda (e) (member e ed)) al))
  ;; groups of such lines: ((points ...) length place)
  (foreach e al
    (setq a (list (list (car e) (cadr e))
                  (tf:vs-len (caddr e))
                  (tf:2d (car (caddr e))))
          b nil)
    (foreach w grp
      (if (or (member (car e) (car w)) (member (cadr e) (car w)))
        (setq a (list (append (car w) (car a)) (+ (cadr w) (cadr a)) (caddr w)))
        (setq b (cons w b))))
    (setq grp (cons a b)))
  ;; every line in both directions: (number from to vertices); the other
  ;; direction of number H is H+1 (H even) or H-1
  (setq h 0
        he nil)
  (foreach e ed
    (setq he (cons (list h (car e) (cadr e) (caddr e))
                   (cons (list (1+ h) (cadr e) (car e) (tf:vs-rev (caddr e))) he))
          h (+ h 2)))
  ;; OUT = (point (direction . line) ...) of the lines that leave a point
  (foreach e he
    (setq x (cadddr e)
          al (- (angle (tf:2d (car x)) (tf:2d (cadr x))) (* 2.0 (atan (caddr (car x)))))
          al (rem (+ al (* 4.0 pi)) (* 2.0 pi))
          out (if (setq q (assoc (cadr e) out))
                (subst (cons (car q) (cons (cons al e) (cdr q))) q out)
                (cons (list (cadr e) (cons al e)) out))))
  ;; walk round every face with the face on the left hand
  (foreach e he
    (if (not (member (car e) seen))
      (progn
        (setq st e
              face nil
              run T)
        (while run
          (setq seen (cons (car st) seen)
                x (cadddr st)
                face (append (cdr (reverse x)) face)
                tw (if (= 0 (rem (car st) 2)) (1+ (car st)) (1- (car st)))
                q (cdr (assoc (caddr st) out))
                al (car (vl-some '(lambda (w) (if (= (car (cdr w)) tw) w)) q))
                best nil)
          ;; the next line clockwise from the way back
          (foreach w q
            (setq k (- al (car w))
                  k (if (<= k 1e-9) (+ k (* 2.0 pi)) k)
                  k (if (= (car (cdr w)) tw) 10.0 k))
            (if (or (null best) (< k (car best))) (setq best (cons k (cdr w)))))
          (setq st (cdr best))
          (if (member (car st) seen) (setq run nil)))
        (setq face (reverse face))
        (if (and (cdr face)
                 (tf:ccw (setq q (tf:vs-pts face T)))
                 (> (tf:area q) 0.01))
          (setq shapes (cons face shapes)
                used (cons (caddr e) used))))))
  (foreach w grp
    (if (> (cadr w) 6.0) (setq loose (cons (caddr w) loose))))
  (list shapes loose))

;; area inside the outline PTS
(defun tf:area (pts / b p s)
  (setq b (car pts)
        p (last pts)
        s 0.0)
  (foreach q pts
    (setq s (+ s (- (* (- (car p) (car b)) (- (cadr q) (cadr b)))
                    (* (- (car q) (car b)) (- (cadr p) (cadr b)))))
          p q))
  (abs (/ s 2.0)))

;; the shapes of the layer LAY near BB: (shapes loose small);
;; each shape (vertices outline area centre original), original = T when it
;; is a closed polyline of the drawing
(defun tf:bld-shapes (lay bb / cl op r j c n keep in g)
  (foreach vb (tf:bld-lines lay bb)
    (cond
      ((car vb) (setq cl (cons (list (cdr vb) T) cl)))
      ;; one line whose own ends meet
      ((and (cddr (cdr vb))
            (<= (distance (tf:2d (cadr vb)) (tf:2d (last vb))) (tf:get "BLD_GAP")))
       (setq cl (cons (list (if (< (distance (tf:2d (cadr vb)) (tf:2d (last vb))) 0.02)
                              (reverse (cdr (reverse (cdr vb))))
                              (cdr vb))
                            nil)
                      cl)))
      (T (setq op (cons (cdr vb) op)))))
  (foreach x cl
    (setq c (tf:vs-pts (car x) T))
    (if (cddr c) (setq r (cons (list (car x) c (tf:area c) (tf:centroid c) (cadr x)) r))))
  ;; open lines that lie on a closed outline add nothing
  (foreach s r
    (setq g (tf:bb (cadr s)))
    (setq op (vl-remove-if
               '(lambda (vs)
                  (and (tf:in-bb (car vs) g 0.05)
                       (tf:in-bb (last vs) g 0.05)
                       (vl-every '(lambda (p) (< (tf:clear p (cadr s)) 0.05))
                                 (tf:vs-pts vs nil))))
               op)))
  (setq j (tf:bld-join (reverse op) bb))
  (foreach vs (car j)
    (setq c (tf:vs-pts vs T)
          r (cons (list vs c (tf:area c) (tf:centroid c) nil) r)))
  ;; the largest first; a shape inside a larger one is a part of it
  (setq r (tf:pick r (vl-sort-i r '(lambda (a b) (> (caddr a) (caddr b)))))
        n 0)
  (foreach s r
    (if (< (caddr s) (tf:get "BLD_MIN"))
      (setq n (1+ n))
      (progn
        (setq c (tf:inner (cadr s))
              in nil)
        (foreach k keep
          (if (and (not in) (tf:in-bb c (tf:bb (cadr k)) 0.0) (tf:inside c (cadr k)))
            (setq in T)))
        (if (not in) (setq keep (cons s keep))))))
  (list (reverse keep) (cadr j) n))

;; the words of the drawing near BB: ((centre text layer) ...), not the ones
;; that TAFNISH wrote on the buildings
(defun tf:bld-texts (bb / ss i e d k a b r lays l)
  (if (setq ss (ssget "_X" '((0 . "TEXT,MTEXT") (410 . "Model"))))
    (progn
      (setq i 0)
      (repeat (sslength ss)
        (setq e (ssname ss i)
              i (1+ i)
              d (entget e)
              k (tf:xdget e)
              l (cdr (assoc 8 d)))
        (if (null (assoc l lays)) (setq lays (cons (cons l (tf:hidden l)) lays)))
        (if (and (null k)
                 (not (cdr (assoc l lays)))
                 (tf:in-bb (cdr (assoc 10 d)) bb 5.0)
                 (not (vl-catch-all-error-p
                        (vl-catch-all-apply 'vla-GetBoundingBox
                          (list (vlax-ename->vla-object e) 'a 'b)))))
          (setq a (vlax-safearray->list a)
                b (vlax-safearray->list b)
                r (cons (list (list (/ (+ (car a) (car b)) 2.0) (/ (+ (cadr a) (cadr b)) 2.0))
                              (tf:ent-text d)
                              l)
                        r))))))
  r)

;; the hatches DOTS and ZIGZAG near BB: ((pattern box outline) ...), one for
;; every boundary of a hatch
(defun tf:bld-hatches (bb / ss i e d r pat cur pl on ty)
  (if (setq ss (ssget "_X" '((0 . "HATCH") (2 . "DOTS,ZIGZAG") (410 . "Model"))))
    (progn
      (setq i 0)
      (repeat (sslength ss)
        (setq e (ssname ss i)
              i (1+ i)
              d (entget e)
              pat (strcase (cdr (assoc 2 d)))
              cur nil
              on nil)
        (if (null (tf:xdget e))
          (foreach x d
            (cond
              ((member (car x) '(92 75))
               (if (cddr cur) (setq r (cons (list pat (tf:bb cur) cur) r)))
               (setq cur nil
                     on (= (car x) 92)
                     pl (if on (/= 0 (logand 2 (cdr x))))
                     ty 1))
              ((and on (not pl) (= (car x) 72)) (setq ty (cdr x)))
              ;; straight edges and polylines; the centre of an arc is left out
              ((and on (= (car x) 10) (or pl (= ty 1)))
               (setq cur (cons (tf:2d (cdr x)) cur)))))))))
  (vl-remove-if-not '(lambda (x) (tf:bb-touch (cadr x) bb 0.0)) r))

;; the press signs of the drawing: middle points
(defun tf:bld-signs (bb / ss i e p r)
  (if (setq ss (ssget "_X" (list '(0 . "LWPOLYLINE") (cons 8 (tf:lay "PRESS")) '(410 . "Model"))))
    (progn
      (setq i 0)
      (repeat (sslength ss)
        (setq e (ssname ss i)
              i (1+ i))
        (if (null (tf:xdget e))
          (progn
            (setq p (tf:2d (vlax-curve-getPointAtParam e (/ (vlax-curve-getEndParam e) 2.0))))
            (if (tf:in-bb p bb 2.0) (setq r (cons p r))))))))
  r)

;; T when the hatch boundary H = (pattern box outline) covers the shape with
;; the outline PTS, the area A and the inner point C
(defun tf:bld-covers (h pts a c)
  (and (tf:in-bb c (cadr h) 0.0)
       (> (tf:area (caddr h)) (* 0.5 a))
       (tf:inside c (caddr h))))

;; the parcel of the shape with the outline PTS. PCS = ((box outline area
;; selected) ...), the selected parcels first. Returns (status parcel):
;; "IN" = in the parcel, "CUT" = it also enters another parcel by more than
;; BLD_TOL, "OUT" = not in a parcel. A parcel that holds the whole of another
;; one (a block outline) does not count.
(defun tf:bld-parcel (pts pcs / bb smp n k near best m cut)
  (setq bb (tf:bb pts)
        smp (tf:samples pts)
        n (max 1 (length smp)))
  (foreach q pcs
    (if (tf:bb-touch (car q) bb 0.0)
      (progn
        (setq k 0)
        (foreach p smp (if (tf:inside p (cadr q)) (setq k (1+ k))))
        (setq near (cons (cons (/ (float k) n) q) near)))))
  (setq near (reverse near))
  (foreach q near
    (if (and (>= (car q) 0.5)
             (or (null best) (< (cadddr q) (* 0.99 (cadddr best)))))
      (setq best q)))
  (foreach q near
    (if (and (not cut) (< (car q) 0.5) (not (eq q best)))
      (progn
        (setq m 0.0)
        (foreach p (append pts smp)
          (if (tf:inside p (caddr q)) (setq m (max m (tf:clear p (caddr q))))))
        (foreach p (caddr q)
          (if (tf:inside p pts) (setq m (max m (tf:clear p pts)))))
        (if (> m (tf:get "BLD_TOL")) (setq cut q)))))
  (cond
    (cut (list "CUT" best (if (or (nth 4 cut) (and best (nth 4 best))) T)))
    (best (list "IN" best (nth 4 best)))
    (T (list "OUT" nil nil))))

;; find the buildings of the parcels PL (items of tf:plist). Returns a list:
;; (kind status parcel shape draw words hatched signed reason)
;;   kind   "B" building, "S" shed, "?" a shape of the stores layer that is
;;          not known, "L" lines that did not close (shape = a point)
;;   draw   T when the outline must be drawn on the layer of its kind
;;   words  list of the words (keys "1" "2" "X") that are still missing
(defun tf:bld-find (pl / bb cl pcs n sb ss2 tx hs sg r kind x1 x2 xb hz hd oth st c a k best
                       pts)
  (setq bb (tf:bb (apply 'append (mapcar 'cadr pl)))
        cl (car (tf:road-env pl))
        n (- (length cl) (length pl)))
  (foreach it pl
    (setq pcs (cons (list (tf:bb (cadr it)) (cadr it) (caddr it) T) pcs)))
  (setq pcs (reverse pcs))
  (foreach q (tf:head cl n)
    (if (tf:bb-touch (car q) bb 5.0)
      (setq pcs (append pcs (list (list (car q) (cadr q) (tf:area (cadr q)) nil))))))
  (setq sb (tf:bld-shapes (cadr (assoc "BLD" *tf:layers*)) bb)
        ss2 (tf:bld-shapes (cadr (assoc "STORE" *tf:layers*)) bb)
        tx (tf:bld-texts bb)
        hs (tf:bld-hatches bb)
        sg (tf:bld-signs bb))
  (setq *tf:bldsmall* (+ (caddr sb) (caddr ss2)))
  (foreach s (append (mapcar '(lambda (x) (cons "B" x)) (car sb))
                     (mapcar '(lambda (x) (cons "S" x)) (car ss2)))
    (setq pts (caddr s)
          a (cadddr s)
          c (tf:inner pts)
          k (tf:bb pts)
          x1 nil x2 nil xb nil hz nil hd nil oth nil)
    (foreach w tx
      (if (and (tf:in-bb (car w) k 0.0) (tf:inside (car w) pts))
        (cond
          ((tf:word-in (cadr w) *tf:w-brix*) (setq xb T))
          ((or (tf:word-in (cadr w) *tf:w-bld1*) (tf:word-in (cadr w) *tf:w-bld2*))
           (if (tf:word-in (cadr w) *tf:w-bld1*) (setq x1 T))
           (if (tf:word-in (cadr w) *tf:w-bld2*) (setq x2 T)))
          ((and (member (strcase (caddr w))
                        (list (strcase (cadr (assoc "STORE" *tf:layers*)))
                              (strcase (cadr (assoc "BLDN" *tf:layers*)))))
                (/= (tf:plain-text (cadr w)) ""))
           (setq oth T)))))
    (foreach h hs
      (if (tf:bld-covers h pts a c)
        (if (= (car h) "ZIGZAG") (setq hz T) (setq hd T))))
    (setq kind (cond
                 ((and (= (car s) "B") xb (not x1)) "S")
                 ((= (car s) "B") "B")
                 ((or xb hz) "S")
                 (x1 "B")
                 (oth nil)
                 (T "?")))
    ;; the same shape on both layers counts once
    (foreach q r
      (if (and kind
               (< (distance (cadddr (cadddr q)) (nth 4 s)) 0.3)
               (< (abs (- (caddr (cadddr q)) a)) (* 0.05 a)))
        (setq kind nil)))
    (if kind
      (progn
        (setq st (tf:bld-parcel pts pcs))
        (if (or (caddr st)
                (and (= (car st) "OUT") (tf:in-bb c bb 0.0)))
          (setq r (cons (list kind (car st) (cadr st) (cdr s)
                              (or (null (nth 5 s))
                                  (and (/= kind "?") (/= kind (car s))))
                              (if (= kind "S")
                                (if xb nil '("X"))
                                (append (if x1 nil '("1")) (if x2 nil '("2"))))
                              (if (= kind "S") hz hd)
                              nil)
                        r))))))
  (setq r (reverse r))
  ;; every sign of the drawing belongs to the nearest shape
  (foreach p sg
    (setq best nil)
    (foreach q r
      (setq pts (cadr (cadddr q)))
      (if (tf:in-bb p (tf:bb pts) (tf:mm 1.5))
        (progn
          (setq k (if (tf:inside p pts) 0.0 (tf:clear p pts)))
          (if (and (<= k (tf:mm 1.5)) (or (null best) (< k (car best))))
            (setq best (cons k q))))))
    (if best
      (setq r (subst (append (tf:head (cdr best) 7) '(T)) (cdr best) r))))
  ;; lines that did not close, inside or near the selected parcels or in no
  ;; parcel at all
  (foreach p (append (cadr sb) (cadr ss2))
    (if (or (vl-some '(lambda (q)
                        (and (cadddr q)
                             (tf:in-bb p (car q) 1.0)
                             (or (tf:inside p (cadr q)) (< (tf:clear p (cadr q)) 1.0))))
                     pcs)
            (and (tf:in-bb p bb 0.0)
                 (not (vl-some '(lambda (q) (and (tf:in-bb p (car q) 0.0) (tf:inside p (cadr q))))
                               pcs))))
      (setq r (append r (list (list "L" "" nil p nil nil nil nil))))))
  r)

;; the key point of an item of tf:bld-find
(defun tf:bld-key (q)
  (if (= (car q) "L") (cadddr q) (cadddr (cadddr q))))

;; the point of the tag "G-Bx:x,y"
(defun tf:tag-pt (k / a b)
  (setq a (vl-string-search ":" k)
        b (vl-string-search "," k))
  (if (and a b)
    (list (atof (substr k (+ a 2) (- b a 1))) (atof (substr k (+ b 2))))))

;; erase what an earlier run drew for the buildings FD (tf:bld-find) and for
;; buildings that are gone: its key point lies in a selected parcel, or in the
;; box of the selection but in no parcel
(defun tf:bld-erase (fd pl / ss i e k p bk bb cl own n)
  (setq bb (tf:bb (apply 'append (mapcar 'cadr pl)))
        n 0)
  (foreach q fd (setq bk (tf:bk-add bk (tf:bld-key q))))
  (if (setq ss (ssget "_X" '((-3 ("TAFNISH")))))
    (progn
      (setq i 0)
      (repeat (sslength ss)
        (setq e (ssname ss i)
              i (1+ i)
              k (tf:xdget e))
        (if (and k (wcmatch k "G-B?:*") (setq p (tf:tag-pt k)))
          (progn
            (if (null cl)
              (setq cl (car (tf:road-env pl))
                    own (mapcar '(lambda (it) (list (tf:bb (cadr it)) (cadr it))) pl)))
            (if (or (tf:bk-find bk p 0.06)
                    (tf:in-any p own)
                    (and (tf:in-bb p bb 0.5) (not (tf:in-any p cl))))
              (progn (entdel e) (setq n (1+ n)))))))))
  n)

(defun tf:bld-tag (kind c) (strcat "G-B" kind ":" (tf:key c 2)))

;; mark the place C on TF-CHECK
(defun tf:bld-flag (c key)
  (tf:circle c (tf:mm 2.5) (tf:lay "CHECK") nil (tf:bld-tag "F" key)))

;; T when the box BX lies inside the outline PTS
(defun tf:box-in (bx pts / ok a)
  (setq ok (vl-every '(lambda (p) (tf:inside p pts)) bx)
        a (last pts))
  (if ok
    (foreach q pts
      (if (and ok (tf:hit bx (list a q))) (setq ok nil))
      (setq a q)))
  ok)

;; write the words WD of a building with the outline PTS, clear of the
;; labels and inside the building; smaller in a small building. The words
;; "building existing" stand side by side, else one above the other.
;; Returns the box they take
(defun tf:bld-name (pts wd key / h0 w cands done h lay col two bx best i str)
  (setq two (cdr wd)
        h0 (tf:h (if (= (car wd) "X") "H_BRX" "H_BLD"))
        lay (tf:lay "BLDN")
        col (tf:col "BLDN")
        cands (cons (tf:inner pts) (tf:head (tf:samples pts) 24)))
  (foreach hf '(1.0 0.75 0.62 0.5 0.4)
    (setq h (* hf h0))
    (foreach up (if two '(nil T) '(nil))
      (foreach c cands
        (if (not done)
          (progn
            (setq bx (if (and two (not up))
                       (tf:box c 0.0 (* 3.7 h) (* 1.4 h))
                       (tf:box c 0.0 (* 2.0 h) (* (if two 2.6 1.4) h))))
            (setq best (list c h up bx))
            (if (and (tf:box-in bx pts) (tf:free bx)) (setq done best)))))))
  (if (null done)
    ;; no free place: the smallest size in the middle, marked
    (setq h (* 0.4 h0)
          done (list (car cands) h nil (tf:box (car cands) 0.0 (* (if two 3.7 2.0) h) (* 1.4 h)))
          best nil))
  (setq w (car done)
        h (cadr done)
        i -1.0)
  (foreach k wd
    (setq str (strcat "{\\fArial|b0|i0|c178|p34;"
                      (cond ((= k "1") *tf:w-bld1*) ((= k "2") *tf:w-bld2*) (T *tf:w-brix*))
                      "}"))
    ;; the first word on the right (or above), the second on the left
    (tf:mtext (cond
                ((not two) w)
                ((caddr done) (list (car w) (- (cadr w) (* i 0.6 h))))
                (T (list (- (car w) (* i 0.9 h)) (cadr w))))
              h str 0.0 lay col (tf:bld-tag "N" key))
    (setq i 1.0))
  (tf:reg (cadddr done))
  (if (null best)
    (progn
      (tf:bld-flag w key)
      (setq *tf:nflag* (1+ *tf:nflag*))))
  (cadddr done))

;; hatch the shape with the vertices VS; HOLE = the box of the words, or nil.
;; The lines of the pattern are the ones of the model sheet.
(defun tf:bld-hatch (vs hole zig key / s ls pat)
  (setq s (* (tf:get (if zig "S_ZIG" "S_DOTS")) (/ (tf:get "SCALE") 1000.0))
        pat (if zig
              (list '(78 . 2)
                    '(53 . 0.0) '(43 . 0.0) '(44 . 0.0)
                    (cons 45 (* 0.125 s)) (cons 46 (* 0.125 s))
                    '(79 . 2) (cons 49 (* 0.125 s)) (cons 49 (* -0.125 s))
                    (cons 53 (/ pi 2.0)) (cons 43 (* 0.125 s)) '(44 . 0.0)
                    (cons 45 (* -0.125 s)) (cons 46 (* 0.125 s))
                    '(79 . 2) (cons 49 (* 0.125 s)) (cons 49 (* -0.125 s)))
              (list '(78 . 1)
                    '(53 . 0.0) '(43 . 0.0) '(44 . 0.0)
                    (cons 45 (* 0.79375 s)) (cons 46 (* 1.5875 s))
                    '(79 . 2) '(49 . 0.0) (cons 49 (* -1.5875 s)))))
  (if (not zig) (tf:ltype "DASHED2" "Dashed (.5x) _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _" 0.25 -0.125))
  (setq ls (append
             (list '(92 . 3) '(72 . 1) '(73 . 1) (cons 93 (length vs)))
             (apply 'append
               (mapcar '(lambda (v) (list (list 10 (car v) (cadr v)) (cons 42 (caddr v)))) vs))
             '((97 . 0))))
  (if hole
    (setq ls (append ls
               (list '(92 . 2) '(72 . 0) '(73 . 1) '(93 . 4))
               (mapcar '(lambda (p) (list 10 (car p) (cadr p))) hole)
               '((97 . 0)))))
  (entmake
    (append
      (list '(0 . "HATCH")
            '(100 . "AcDbEntity")
            (cons 8 (tf:lay "HATCH")))
      (if zig nil (list '(6 . "DASHED2")))
      '((62 . 30))
      (if zig nil
        (list (cons 48 (/ (* 3.0 (/ (tf:get "SCALE") 1000.0)) (max 1e-6 (getvar "LTSCALE"))))
              '(370 . 9)))
      (list '(100 . "AcDbHatch")
            '(10 0.0 0.0 0.0)
            '(210 0.0 0.0 1.0)
            (cons 2 (if zig "ZIGZAG" "DOTS"))
            '(70 . 0)
            '(71 . 0)
            (cons 91 (if hole 2 1)))
      ls
      (list '(75 . 0) '(76 . 1) '(52 . 0.0) (cons 41 s) '(77 . 0))
      pat
      (list '(98 . 1) '(10 0.0 0.0 0.0)
            (tf:xd (tf:bld-tag "H" key))))))

;; the outline PTS without the points that lie on a straight wall (0.15 m)
(defun tf:bld-long (pts / go l r a b)
  (setq go T)
  (while (and go (cdddr pts))
    (setq go nil
          a (last pts)
          l pts
          r nil)
    (while l
      (setq b (if (cdr l) (cadr l) (car pts)))
      (if (and (not go) (< (tf:pseg (car l) a b) 0.15))
        (setq go T)
        (setq r (cons (car l) r)))
      (setq a (car l)
            l (cdr l)))
    (setq pts (reverse r)))
  pts)

;; the walls of the shape PTS, the best one for the press sign first:
;; ((weight from to) ...). As on the model sheet the sign stands on a wall
;; that looks north or south, a long one with much open yard of the parcel PO
;; in front of it: weight = length (8 m count) x yard (10 m count). OTH =
;; outlines of the other shapes, the yard ends at them
(defun tf:bld-walls (pts po oth / rl i a l sg m n d ws)
  (setq rl (list (list 0 (tf:bb po) po) (list 1 (tf:bb pts) pts))
        i 2)
  (foreach o oth
    (if (tf:bb-touch (tf:bb o) (tf:bb pts) (tf:mm 10.0))
      (setq rl (cons (list i (tf:bb o) o) rl)
            i (1+ i))))
  (setq sg (if (tf:ccw pts) 1.0 -1.0)
        pts (tf:bld-long pts)
        a (last pts))
  (foreach q pts
    (setq l (distance a q))
    (if (> l (tf:mm 0.6))
      (progn
        ;; N points out of the building, M lies just outside the wall
        (setq n (list (/ (* sg (- (cadr q) (cadr a))) l) (/ (* sg (- (car a) (car q))) l))
              m (list (+ (/ (+ (car a) (car q)) 2.0) (* 0.02 (car n)))
                      (+ (/ (+ (cadr a) (cadr q)) 2.0) (* 0.02 (cadr n))))
              d (if (tf:inside m po)
                  (car (cond ((tf:road-cast m n rl (tf:mm 10.0))) ((list (tf:mm 10.0)))))
                  0.0)
              ws (cons (list (* (min l (tf:mm 8.0))
                                (max d 0.05)
                                (if (> (abs (cadr n)) 0.7) 1.0 0.05))
                             a q)
                       ws))))
    (setq a q))
  (vl-sort ws '(lambda (x y) (> (car x) (car y)))))

;; the press sign of the shape with the outline PTS in the parcel PO (its
;; outline). OTH = outlines of the other shapes. As on the model sheet: an S
;; of a fixed size and angle, its middle on a wall that looks north or south,
;; about the middle of that wall, one end in the building and the other end
;; in the yard of the parcel. T when a clear place was found
(defun tf:bld-press (pts po oth key / a l ws f c done e1 e2 bx k col)
  (setq col (tf:col "PRESS")
        ws (tf:bld-walls pts po oth))
  ;; the last round takes the first place that is right but not clear
  (foreach rnd '((1.0 T) (0.8 T) (0.5 T) (1.0 nil) (0.5 nil))
    (setq f (tf:mm (car rnd)))
    (foreach w ws
      (foreach u '(0.5 0.42 0.58 0.35 0.65 0.25 0.75 0.15 0.85)
        (if (not done)
          (progn
            (setq a (cadr w)
                  l (caddr w)
                  c (list (+ (car a) (* u (- (car l) (car a))))
                          (+ (cadr a) (* u (- (cadr l) (cadr a)))))
                  e1 (list (+ (car c) (* 0.344 f)) (- (cadr c) (* 1.221 f)))
                  e2 (list (- (car c) (* 0.368 f)) (+ (cadr c) (* 1.191 f)))
                  k (if (tf:inside e1 pts) 1 0)
                  k (+ k (if (tf:inside e2 pts) 1 0))
                  bx (tf:box c (* pi (/ 106.45 180.0)) (* 2.6 f) (* 1.1 f)))
            (if (and (= k 1)
                     (tf:inside e1 po)
                     (tf:inside e2 po)
                     (not (vl-some '(lambda (o)
                                      (and (tf:in-bb c (tf:bb o) 3.0)
                                           (or (tf:inside e1 o) (tf:inside e2 o))))
                                   oth))
                     (or (not (cadr rnd)) (tf:free bx)))
              (setq done (list c f bx (cadr rnd)))))))))
  (if done
    (progn
      (setq c (car done)
            f (cadr done))
      (entmake
        (append
          (list '(0 . "LWPOLYLINE")
                '(100 . "AcDbEntity")
                (cons 8 (tf:lay "PRESS"))
                '(6 . "Continuous"))
          (tf:cl col)
          (list '(100 . "AcDbPolyline")
                '(90 . 4)
                '(70 . 128)
                '(43 . 0.0))
          (apply 'append
            (mapcar '(lambda (v)
                       (list (list 10 (+ (car c) (* f (car v))) (+ (cadr c) (* f (cadr v))))
                             (cons 42 (caddr v))))
                    '((0.344 -1.221 -1.044457) (-0.439 -0.601 0.0)
                      (0.439 0.601 1.0) (-0.368 1.191 0.0))))
          (list (tf:xd (tf:bld-tag "P" key)))))
      (tf:reg (caddr done))))
  (if done T))

;; the press signs that are missing on the buildings FD (tf:bld-find). They
;; have only one good place, the middle of a wall, and the labels have many:
;; so the signs come first and the labels keep clear of them. Returns the
;; buildings that got a sign
(defun tf:bld-press-all (fd / oth sh r)
  (foreach q fd
    (if (/= (car q) "L") (setq oth (cons (cadr (cadddr q)) oth))))
  (foreach q fd
    (setq sh (cadddr q))
    (if (and (member (car q) '("B" "S"))
             (= (cadr q) "IN")
             (not (nth 7 q))
             (tf:bld-press (cadr sh) (caddr (caddr q)) (vl-remove (cadr sh) oth) (tf:bld-key q)))
      (setq r (cons q r))))
  r)

;; draw what is missing on the buildings FD (tf:bld-find) and report; SGN =
;; the buildings that got their press sign from tf:bld-press-all. The
;; register must hold the labels that are already placed
(defun tf:bld-draw (fd sgn / nb ns np nh nw no nf ncut nout nq nl key sh bx)
  (princ "\nBuildings and sheds ...")
  (setq nb 0 ns 0 np 0 nh 0 nw 0 no 0 nf 0 ncut 0 nout 0 nq 0 nl 0)
  (foreach q fd
    (setq key (tf:bld-key q)
          sh (cadddr q))
    (cond
      ((= (car q) "L") (setq nl (1+ nl)) (tf:bld-flag key key))
      ((= (car q) "?") (setq nq (1+ nq)) (tf:bld-flag (tf:inner (cadr sh)) key))
      ((= (cadr q) "OUT") (setq nout (1+ nout)) (tf:bld-flag (tf:inner (cadr sh)) key))
      (T
       (if (= (car q) "S") (setq ns (1+ ns)) (setq nb (1+ nb)))
       (if (nth 4 q)
         (progn
           (setq nw (1+ nw))
           (tf:bld-outline (car sh) (tf:lay (if (= (car q) "S") "STORE" "BLD")) key)))
       (setq bx (if (nth 5 q) (tf:bld-name (cadr sh) (nth 5 q) key)))
       (if (not (nth 6 q))
         (progn
           (setq nh (1+ nh))
           (tf:bld-hatch (car sh)
                         (if (and bx (tf:box-in bx (cadr sh))) bx)
                         (= (car q) "S")
                         key)))
       (cond
         ((= (cadr q) "CUT")
          (setq ncut (1+ ncut))
          (tf:bld-flag (tf:inner (cadr sh)) key))
         ((nth 7 q) (setq no (1+ no)))
         ((member q sgn) (setq np (1+ np)))
         (T (setq nf (1+ nf))
            (tf:bld-flag (tf:inner (cadr sh)) key))))))
  (princ (strcat " " (itoa nb) " building(s), " (itoa ns) " shed(s); "
                 (itoa nw) " outline(s) closed or put on their layer, "
                 (itoa nh) " hatched, "
                 (itoa np) " press sign(s) drawn, " (itoa no) " already in the drawing."))
  (if (> (+ ncut nout nq nl nf) 0)
    (princ (strcat "\nTo check, marked on layer " (tf:lay "CHECK") ": "
                   (itoa ncut) " across a parcel boundary (no press sign), "
                   (itoa nout) " outside all parcels, "
                   (itoa nq) " unknown shape(s) on layer " (cadr (assoc "STORE" *tf:layers*)) ", "
                   (itoa nl) " group(s) of lines that did not close, "
                   (itoa nf) " without a place for the press sign.")))
  (if (> *tf:bldsmall* 0)
    (princ (strcat "\n" (itoa *tf:bldsmall*) " closed shape(s) smaller than "
                   (rtos (tf:get "BLD_MIN") 2 1) " m2 left out (setting BLD_MIN)."))))

;; the closed outline of a building
(defun tf:bld-outline (vs lay key)
  (entmake
    (append
      (list '(0 . "LWPOLYLINE")
            '(100 . "AcDbEntity")
            (cons 8 lay)
            '(100 . "AcDbPolyline")
            (cons 90 (length vs))
            '(70 . 1)
            '(43 . 0.0))
      (apply 'append
        (mapcar '(lambda (v) (list (list 10 (car v) (cadr v)) (cons 42 (caddr v)))) vs))
      (list (tf:xd (tf:bld-tag "O" key))))))

;; TFBLD : buildings and sheds alone
(defun c:TFBLD (/ ss pl fd segs)
  (tf:begin)
  (princ "\nSelect the parcels (closed polylines): ")
  (if (setq ss (tf:sel-parcels))
    (if (setq pl (tf:plist ss))
      (progn
        (princ "\nReading the buildings ...")
        (setq fd (tf:bld-find pl)
              segs (tf:segs ss))
        (tf:bld-erase fd pl)
        (tf:obst segs)
        ;; the names keep clear of the texts, whatever OBST_TEXT says
        (if (<= (tf:get "OBST_TEXT") 0.5) (tf:reg-texts (tf:segbb segs)))
        (tf:bld-draw fd (tf:bld-press-all fd))
        (tf:report))
      (princ "\nNo closed polylines in the selection.")))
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
;; points PTS = ((number x y ename) ...), the check marks around the
;; selection, and the frame.
(defun tf:erase-local (ss segs pts / bb m i sx e k c)
  (setq bb (tf:segbb segs)
        m (tf:mm 10.0)
        bb (list (- (car bb) m) (- (cadr bb) m) (+ (caddr bb) m) (+ (cadddr bb) m)))
  (tf:erase-points pts)
  ;; tf:erase-dists leaves the selected sides in the register
  (tf:erase-dists segs)
  (tf:erase-roads)
  (setq *tf:dk* (if (> (tf:get "LINK_ON") 0.5) (tf:erase-links ss segs)))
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
          ;; check marks, and point numbers of older drawings that do not
          ;; say which point they belong to
          ((member k '("G-PTNO" "G-FLAG"))
           (setq c (cdr (assoc (if (= k "G-FLAG") 10 11) (entget e))))
           (if (and (>= (car c) (car bb)) (<= (car c) (caddr bb))
                    (>= (cadr c) (cadr bb)) (<= (cadr c) (cadddr bb)))
             (entdel e))))))))

;; ASK = T: the sheet data are asked first, and nothing else is asked
(defun tf:all (ask / ss segs pl nl np r fd bld sgn)
  (tf:begin)
  (if ask (tf:ask-data))
  (princ "\nSelect all the parcels of the block (closed polylines): ")
  (if (setq ss (tf:sel-parcels))
    (progn
      (tf:find-corners ss)
      (setq segs (tf:sides ss)
            pl (tf:plist ss)
            bld (and pl (> (tf:get "BLD_ON") 0.5)))
      ;; questions first (none with TF), then everything runs without stopping
      (setq nl (if pl (tf:number-parcels pl))
            np (tf:number-points ss))
      (setq r (tf:frame-choose segs nil))
      (if bld
        (progn
          (princ "\nReading the buildings ...")
          (setq fd (tf:bld-find pl))
          (tf:bld-erase fd pl)))
      (tf:erase-local ss segs (append (mapcar 'caddr (car np)) (caddr np)))
      (if nl (tf:store-pnos nl))
      (tf:obst segs)
      (if bld (setq sgn (tf:bld-press-all fd)))
      (if nl (tf:label-parcels nl))
      ;; road names before the side lengths, so the lengths keep clear of them
      (if (and pl (> (tf:get "ROAD_ON") 0.5)) (tf:label-roads pl))
      (if bld (tf:bld-draw fd sgn))
      (tf:label-dists segs)
      ;; every used corner gets its circle, the old ones too
      (tf:make-points (append (mapcar '(lambda (x) (list (car x) (cadr x))) (car np))
                              (cadr np)))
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

(princ "\nTAFNISH 2 loaded. Type TF : it asks the sheet data, then finishes the whole sheet. TFPICKNO : select the survey point blocks by hand. TFBLD : buildings and sheds alone.")
;; signature of the editor, shown when the file is loaded
(princ "\nEditor: Eng. Saeed Riad Ali")
(princ "\n\U+0627\U+0644\U+0645\U+062D\U+0631\U+0631: \U+0645. \U+0633\U+0639\U+064A\U+062F \U+0631\U+064A\U+0627\U+0636 \U+0639\U+0644\U+064A")
(princ)
