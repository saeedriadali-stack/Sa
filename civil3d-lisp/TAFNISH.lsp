;;; ===========================================================================
;;;  TAFNISH.lsp  -  Finishing tools for land-settlement block sheets
;;;  Works in AutoCAD / Civil 3D 2019 and later (plain AutoLISP + vlax-curve).
;;;
;;;  The file is pure ASCII on purpose: Arabic words that are written into the
;;;  drawing are stored as \U+XXXX codes, so the file loads the same way in
;;;  every AutoCAD version and Windows language.
;;;
;;;  Drawing units are assumed to be METRES (grid coordinates E, N).
;;;
;;;  Commands
;;;    TFHELP    list of commands
;;;    TFSET     settings (scale, text heights, decimals ...)
;;;    TFLAY     create all finishing layers
;;;    TFPARCEL  parcel number + area inside each parcel you pick
;;;    TFDIST    boundary lengths on every side (shared sides written once)
;;;    TFPTS     number the boundary corner points
;;;    TFCTABLE  coordinates table of the numbered points (+ CSV file)
;;;    TFATABLE  areas table of the numbered parcels (+ CSV file)
;;;    TFFRAME   sheet frame, title, north arrow and (optional) grid
;;;    TFGRID    coordinate grid crosses and edge labels only
;;;
;;;  EDIT THE TWO LISTS BELOW to match the approved finishing specification
;;;  (layer names / colours, text heights in paper millimetres).
;;; ===========================================================================

(vl-load-com)

;;; --- layers:  key  layer-name  colour --------------------------------------
(setq *tf:layers*
  '(("PARCEL" "TF-PARCEL"    7)   ; parcel boundaries
    ("PNO"    "TF-PARCEL-NO" 1)   ; parcel numbers
    ("AREA"   "TF-AREA"      3)   ; parcel areas
    ("DIST"   "TF-DIST"      4)   ; side lengths
    ("PT"     "TF-POINT"     2)   ; corner point marks
    ("PTNO"   "TF-POINT-NO"  2)   ; corner point numbers
    ("GRID"   "TF-GRID"      8)   ; grid crosses and grid labels
    ("FRAME"  "TF-FRAME"     7)   ; sheet frame
    ("TITLE"  "TF-TITLE"     7)   ; title and north arrow
    ("TABLE"  "TF-TABLE"     7))) ; tables

;;; --- default settings (heights and sizes are PAPER millimetres) -------------
(setq *tf:defaults*
  '(("SCALE"      . 2500.0)  ; plot scale 1:2500
    ("H_PNO"      . 3.0)     ; parcel number text height
    ("H_AREA"     . 2.0)     ; area text height
    ("AREA_ON"    . 1.0)     ; 1 = write area under parcel number, 0 = no
    ("H_DIST"     . 1.8)     ; side length text height
    ("H_PT"       . 1.8)     ; point number text height
    ("R_PT"       . 0.5)     ; point mark (circle) radius
    ("H_GRID"     . 2.0)     ; grid label text height
    ("H_TITLE"    . 6.0)     ; title text height
    ("H_TABLE"    . 2.5)     ; table text height
    ("DEC_DIST"   . 2.0)     ; decimals of side lengths
    ("DEC_AREA"   . 0.0)     ; decimals of areas
    ("DEC_COORD"  . 2.0)     ; decimals of coordinates
    ("GRID_MM"    . 100.0)   ; grid interval on paper
    ("CROSS_MM"   . 6.0)     ; grid cross size on paper
    ("FRAME_MM"   . 12.0)    ; gap between inner and outer frame
    ("TABLE_ROWS" . 40.0)))  ; rows per table column before it wraps

(setq *tf:setlist*
  '(("SCALE"      "Plot scale 1:")
    ("H_PNO"      "Parcel number text height (paper mm)")
    ("H_AREA"     "Area text height (paper mm)")
    ("AREA_ON"    "Write area under parcel number (1 = yes, 0 = no)")
    ("H_DIST"     "Side length text height (paper mm)")
    ("H_PT"       "Point number text height (paper mm)")
    ("R_PT"       "Point mark radius (paper mm)")
    ("H_GRID"     "Grid label text height (paper mm)")
    ("H_TITLE"    "Title text height (paper mm)")
    ("H_TABLE"    "Table text height (paper mm)")
    ("DEC_DIST"   "Decimals of side lengths")
    ("DEC_AREA"   "Decimals of areas")
    ("DEC_COORD"  "Decimals of coordinates")
    ("GRID_MM"    "Grid interval (paper mm)")
    ("CROSS_MM"   "Grid cross size (paper mm)")
    ("FRAME_MM"   "Gap between inner and outer frame (paper mm)")
    ("TABLE_ROWS" "Table rows before wrapping to a new column")))

(if (null *tf:pno*) (setq *tf:pno* 1))
(if (null *tf:ptno*) (setq *tf:ptno* 1))

;;; ===========================================================================
;;;  helpers
;;; ===========================================================================

(defun tf:get (key / v)
  (if (and (setq v (getenv (strcat "TAFNISH_" key))) (/= v ""))
    (atof v)
    (cdr (assoc key *tf:defaults*))))

(defun tf:put (key val)
  (setenv (strcat "TAFNISH_" key) (rtos val 2 4))
  val)

;; paper millimetres -> drawing units (metres)
(defun tf:mm (mm) (* mm (/ (tf:get "SCALE") 1000.0)))

(defun tf:h (key) (tf:mm (tf:get key)))

(defun tf:3d (p) (list (car p) (cadr p) 0.0))

(defun tf:key (p dec)
  (strcat (rtos (car p) 2 dec) "," (rtos (cadr p) 2 dec)))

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

;; just: 0 = left / baseline, 1 = middle centre
(defun tf:text (pt h str ang lay just / p)
  (setq p (tf:3d pt))
  (entmake
    (append
      (list '(0 . "TEXT")
            (cons 8 lay)
            (cons 10 p)
            (cons 40 h)
            (cons 1 str)
            (cons 50 ang)
            (cons 7 (tf:style)))
      (if (= just 1)
        (list '(72 . 1) (cons 11 p) '(73 . 2))
        nil))))

(defun tf:line (p1 p2 lay)
  (entmake
    (list '(0 . "LINE")
          (cons 8 lay)
          (cons 10 (tf:3d p1))
          (cons 11 (tf:3d p2)))))

(defun tf:pline (pts closed lay width)
  (entmake
    (append
      (list '(0 . "LWPOLYLINE")
            '(100 . "AcDbEntity")
            (cons 8 lay)
            '(100 . "AcDbPolyline")
            (cons 90 (length pts))
            (cons 70 (if closed 1 0))
            (cons 43 width))
      (mapcar '(lambda (p) (list 10 (car p) (cadr p))) pts))))

;; vertices of a LWPOLYLINE as list of (x y)
(defun tf:verts (e / r)
  (foreach d (entget e)
    (if (= (car d) 10)
      (setq r (cons (list (cadr d) (caddr d)) r))))
  (setq r (reverse r))
  ;; drop a repeated closing vertex
  (if (and (cdr r) (equal (car r) (last r) 1e-4))
    (setq r (reverse (cdr (reverse r)))))
  r)

;; reorder list LST by a list of indices
(defun tf:pick (lst idx)
  (mapcar '(lambda (j) (nth j lst)) idx))

;; centroid of a polygon (computed relative to the first vertex for accuracy)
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

;; a label point that is always inside the polygon:
;; the centroid when it is inside, otherwise the middle of the widest
;; span of the polygon on the horizontal line through the centroid.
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

;; read / write the number stored on an entity
(defun tf:xd (e / x)
  (if (setq x (cdr (assoc -3 (entget e '("TAFNISH")))))
    (cdr (assoc 1000 (cdr (car x))))))

(defun tf:xdlist (str)
  (list -3 (list "TAFNISH" (cons 1000 str))))

;;; --- command wrapper --------------------------------------------------------

(defun tf:begin ()
  (setq *tf:olderr* *error*
        *error* tf:err
        *tf:sv* (list (getvar "CMDECHO") (getvar "DIMZIN")))
  (setvar "CMDECHO" 0)
  (setvar "DIMZIN" 0)
  (command-s "_.UNDO" "_BEGIN")
  (regapp "TAFNISH")
  (tf:style))

(defun tf:end ()
  (command-s "_.UNDO" "_END")
  (if *tf:sv*
    (progn
      (setvar "CMDECHO" (car *tf:sv*))
      (setvar "DIMZIN" (cadr *tf:sv*))))
  (if *tf:olderr* (setq *error* *tf:olderr*))
  (setq *tf:sv* nil *tf:olderr* nil)
  (princ))

(defun tf:err (msg)
  (if (not (member msg '("Function cancelled" "quit / exit abort" "console break")))
    (princ (strcat "\nTAFNISH error: " msg)))
  (tf:end))

;;; ===========================================================================
;;;  TFSET / TFLAY / TFHELP
;;; ===========================================================================

(defun c:TFSET (/ v)
  (foreach s *tf:setlist*
    (initget 4)
    (setq v (getreal (strcat "\n" (cadr s) " <" (rtos (tf:get (car s)) 2 2) ">: ")))
    (if (and v (or (/= (car s) "SCALE") (> v 0.0)))
      (tf:put (car s) v)))
  (princ "\nSettings saved.")
  (princ))

(defun c:TFLAY ()
  (foreach l *tf:layers* (tf:lay (car l)))
  (tf:style)
  (princ (strcat "\n" (itoa (length *tf:layers*)) " finishing layers are ready."))
  (princ))

(defun c:TFHELP ()
  (princ "\n--- TAFNISH : finishing of settlement block sheets ---")
  (princ "\n TFSET     settings (scale, text heights, decimals)")
  (princ "\n TFLAY     create the finishing layers")
  (princ "\n TFPARCEL  parcel number + area (pick parcels one by one)")
  (princ "\n TFDIST    side lengths on parcel boundaries")
  (princ "\n TFPTS     number the corner points")
  (princ "\n TFCTABLE  coordinates table + CSV")
  (princ "\n TFATABLE  areas table + CSV")
  (princ "\n TFFRAME   frame, title, north arrow, grid")
  (princ "\n TFGRID    coordinate grid only")
  (princ))

;;; ===========================================================================
;;;  TFPARCEL  - parcel number and area
;;; ===========================================================================

(defun tf:parcel-label (e no / ed pts c a hn ha)
  (setq ed (entget e)
        pts (tf:verts e))
  (if (< (length pts) 3)
    nil
    (progn
      (setq c (tf:inner pts)
            a (vlax-curve-getArea e)
            hn (tf:h "H_PNO")
            ha (tf:h "H_AREA"))
      (if (> (tf:get "AREA_ON") 0.5)
        (progn
          (tf:text (list (car c) (+ (cadr c) (* 0.7 ha))) hn no 0.0 (tf:lay "PNO") 1)
          (tf:text (list (car c) (- (cadr c) (* 0.6 hn) (* 0.4 ha)))
                   ha
                   (rtos a 2 (fix (tf:get "DEC_AREA")))
                   0.0
                   (tf:lay "AREA")
                   1))
        (tf:text c hn no 0.0 (tf:lay "PNO") 1))
      (entmod
        (append (subst (cons 8 (tf:lay "PARCEL")) (assoc 8 ed) ed)
                (list (tf:xdlist no))))
      a)))

(defun c:TFPARCEL (/ go sel e n a cnt)
  (tf:begin)
  (setq go T cnt 0)
  (while go
    (setvar "ERRNO" 0)
    (initget "Number")
    (setq sel (entsel (strcat "\nPick boundary of parcel "
                              (itoa *tf:pno*)
                              " or [Number] (Enter = finish): ")))
    (cond
      ((= sel "Number")
       (initget 6)
       (if (setq n (getint (strcat "\nNext parcel number <" (itoa *tf:pno*) ">: ")))
         (setq *tf:pno* n)))
      ((null sel)
       (if (= (getvar "ERRNO") 7)
         (princ "\nNothing picked, try again.")
         (setq go nil)))
      (T
       (setq e (car sel))
       (cond
         ((/= (cdr (assoc 0 (entget e))) "LWPOLYLINE")
          (princ "\nThat is not a polyline. Parcels must be closed polylines."))
         ((setq a (tf:parcel-label e (itoa *tf:pno*)))
          (princ (strcat "\nParcel " (itoa *tf:pno*) " : area = " (rtos a 2 2) " m2"))
          (setq *tf:pno* (1+ *tf:pno*)
                cnt (1+ cnt)))
         (T (princ "\nPolyline has fewer than 3 vertices."))))))
  (princ (strcat "\n" (itoa cnt) " parcel(s) labelled."))
  (tf:end))

;;; ===========================================================================
;;;  TFDIST  - side lengths
;;; ===========================================================================

(defun c:TFDIST (/ ss i e j n d1 d2 d pm p1 p2 ang k keys h lay dec cnt)
  (tf:begin)
  (princ "\nSelect parcel boundaries (polylines): ")
  (if (setq ss (ssget '((0 . "LWPOLYLINE"))))
    (progn
      (setq i 0
            cnt 0
            h (tf:h "H_DIST")
            lay (tf:lay "DIST")
            dec (fix (tf:get "DEC_DIST")))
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
                    p1 (vlax-curve-getPointAtParam e j)
                    p2 (vlax-curve-getPointAtParam e (1+ j))
                    k (tf:key pm 1))
              ;; a side shared by two parcels is written once
              (if (not (member k keys))
                (progn
                  (setq keys (cons k keys)
                        ang (angle p1 p2))
                  ;; keep the text readable from the bottom / right of the sheet
                  (if (and (> ang (+ (/ pi 2.0) 1e-6))
                           (<= ang (+ (* 1.5 pi) 1e-6)))
                    (setq ang (- ang pi)))
                  (tf:text (polar pm (+ ang (/ pi 2.0)) (* 0.9 h))
                           h
                           (rtos d 2 dec)
                           ang
                           lay
                           1)
                  (setq cnt (1+ cnt))))))
          (setq j (1+ j))))
      (princ (strcat "\n" (itoa cnt) " side length(s) written."))))
  (tf:end))

;;; ===========================================================================
;;;  TFPTS  - corner point numbers
;;; ===========================================================================

;; numbered points already in the drawing: list of (no x y), sorted by number
(defun tf:points-read (/ ss i e no c r)
  (if (setq ss (ssget "_X" '((0 . "CIRCLE") (-3 ("TAFNISH")))))
    (progn
      (setq i 0)
      (repeat (sslength ss)
        (setq e (ssname ss i)
              i (1+ i))
        (if (setq no (tf:xd e))
          (setq c (cdr (assoc 10 (entget e)))
                r (cons (list no (car c) (cadr c)) r))))))
  (tf:pick r (vl-sort-i r '(lambda (a b) (< (atoi (car a)) (atoi (car b)))))))

(defun c:TFPTS (/ ss i keys k all ord n r h lay1 lay2 old mx cnt)
  (tf:begin)
  ;; points that are already numbered are not numbered again
  (setq old (tf:points-read) mx 0)
  (foreach q old
    (setq keys (cons (tf:key (cdr q) 2) keys)
          mx (max mx (atoi (car q)))))
  (if old (setq *tf:ptno* (1+ mx)))
  (princ "\nSelect parcel boundaries (polylines): ")
  (if (setq ss (ssget '((0 . "LWPOLYLINE"))))
    (progn
      (setq i 0)
      (repeat (sslength ss)
        (foreach p (tf:verts (ssname ss i))
          (setq k (tf:key p 2))
          (if (not (member k keys))
            (setq keys (cons k keys)
                  all (cons p all))))
        (setq i (1+ i)))
      (setq all (reverse all))
      (initget "S N")
      (setq ord (getkword "\nNumbering order [S = as selected / N = north to south] <S>: "))
      (if (= ord "N")
        (setq all
          (tf:pick all
            (vl-sort-i all
              '(lambda (a b)
                 (if (equal (cadr a) (cadr b) 0.005)
                   (< (car a) (car b))
                   (> (cadr a) (cadr b))))))))
      (initget 6)
      (if (setq n (getint (strcat "\nFirst point number <" (itoa *tf:ptno*) ">: ")))
        (setq *tf:ptno* n))
      (setq r (tf:h "R_PT")
            h (tf:h "H_PT")
            lay1 (tf:lay "PT")
            lay2 (tf:lay "PTNO")
            cnt 0)
      (foreach p all
        (entmake
          (list '(0 . "CIRCLE")
                (cons 8 lay1)
                (cons 10 (tf:3d p))
                (cons 40 r)
                (tf:xdlist (itoa *tf:ptno*))))
        (tf:text (list (+ (car p) (* 1.5 r)) (+ (cadr p) (* 1.5 r)))
                 h
                 (itoa *tf:ptno*)
                 0.0
                 lay2
                 0)
        (setq *tf:ptno* (1+ *tf:ptno*)
              cnt (1+ cnt)))
      (princ (strcat "\n" (itoa cnt) " point(s) numbered."))))
  (tf:end))

;;; ===========================================================================
;;;  tables
;;; ===========================================================================

(defun tf:trow (x y cells ws h rh lay)
  (mapcar
    '(lambda (c w)
       (tf:text (list (+ x (/ w 2.0)) (- y (/ rh 2.0))) h c 0.0 lay 1)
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
    (tf:text (list (+ x0 (/ tw 2.0)) (+ y0 rh)) (* 1.2 h) title 0.0 lay 1)
    (tf:trow x0 y0 heads ws h rh lay)
    (setq y (- y0 rh))
    (foreach r chunk
      (tf:trow x0 y r ws h rh lay)
      (setq y (- y rh)))
    ;; horizontal lines
    (setq i 0)
    (repeat (+ 2 (length chunk))
      (tf:line (list x0 (- y0 (* i rh))) (list (+ x0 tw) (- y0 (* i rh))) lay)
      (setq i (1+ i)))
    ;; vertical lines
    (setq x x0)
    (tf:line (list x y0) (list x y) lay)
    (foreach w ws
      (setq x (+ x w))
      (tf:line (list x y0) (list x y) lay))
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

;;; --- TFCTABLE : coordinates table -------------------------------------------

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
     ;; LINES was started with the header and built by CONS, so reverse it
     (tf:table ins
               "\\U+062C\\U+062F\\U+0648\\U+0644 \\U+0627\\U+0644\\U+0625\\U+062D\\U+062F\\U+0627\\U+062B\\U+064A\\U+0627\\U+062A"
               (list "\\U+0631\\U+0642\\U+0645 \\U+0627\\U+0644\\U+0646\\U+0642\\U+0637\\U+0629" "\\U+0634\\U+0631\\U+0642\\U+064A\\U+0627\\U+062A" "\\U+0634\\U+0645\\U+0627\\U+0644\\U+064A\\U+0627\\U+062A")
               (reverse rows)
               '(22.0 32.0 32.0))
     (tf:csv "-points.csv" (reverse lines))
     (princ (strcat "\n" (itoa (length pts)) " point(s) in the table."))))
  (tf:end))

;;; --- TFATABLE : areas table --------------------------------------------------

;; numbered parcels in the drawing: list of (no area), sorted by number
(defun tf:parcels-read (/ ss i e no r)
  (if (setq ss (ssget "_X" '((0 . "LWPOLYLINE") (-3 ("TAFNISH")))))
    (progn
      (setq i 0)
      (repeat (sslength ss)
        (setq e (ssname ss i)
              i (1+ i))
        (if (setq no (tf:xd e))
          (setq r (cons (list no (vlax-curve-getArea e)) r))))))
  (tf:pick r (vl-sort-i r '(lambda (a b) (< (atoi (car a)) (atoi (car b)))))))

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
     (setq rows (cons (list "\\U+0627\\U+0644\\U+0645\\U+062C\\U+0645\\U+0648\\U+0639" (rtos tot 2 dec) (rtos (/ tot 1000.0) 2 3)) rows))
     (tf:table ins
               "\\U+062C\\U+062F\\U+0648\\U+0644 \\U+0627\\U+0644\\U+0645\\U+0633\\U+0627\\U+062D\\U+0627\\U+062A"
               (list "\\U+0631\\U+0642\\U+0645 \\U+0627\\U+0644\\U+0642\\U+0637\\U+0639\\U+0629" "\\U+0627\\U+0644\\U+0645\\U+0633\\U+0627\\U+062D\\U+0629 \\U+06452" "\\U+0627\\U+0644\\U+0645\\U+0633\\U+0627\\U+062D\\U+0629 \\U+062F\\U+0648\\U+0646\\U+0645")
               (reverse rows)
               '(24.0 30.0 30.0))
     (tf:csv "-areas.csv" (reverse lines))
     (princ (strcat "\n" (itoa (length pcs)) " parcel(s), total area = " (rtos tot 2 2) " m2"))))
  (tf:end))

;;; ===========================================================================
;;;  TFGRID / TFFRAME
;;; ===========================================================================

;; grid crosses inside the window P1-P2, ticks and coordinates on its edges
(defun tf:grid-draw (p1 p2 / x1 y1 x2 y2 step cs h lay gx gy x y)
  (setq x1 (min (car p1) (car p2))
        x2 (max (car p1) (car p2))
        y1 (min (cadr p1) (cadr p2))
        y2 (max (cadr p1) (cadr p2))
        step (tf:mm (tf:get "GRID_MM"))
        cs (* 0.5 (tf:mm (tf:get "CROSS_MM")))
        h (tf:h "H_GRID")
        lay (tf:lay "GRID")
        gx (* step (fix (/ x1 step)))
        gy (* step (fix (/ y1 step))))
  (if (< gx (- x1 1e-6)) (setq gx (+ gx step)))
  (if (< gy (- y1 1e-6)) (setq gy (+ gy step)))
  ;; eastings: ticks and labels on the bottom and top edges
  (setq x gx)
  (while (<= x (+ x2 1e-6))
    (tf:line (list x y1) (list x (+ y1 cs)) lay)
    (tf:line (list x y2) (list x (- y2 cs)) lay)
    (tf:text (list x (- y1 (* 1.2 h))) h (rtos x 2 0) 0.0 lay 1)
    (tf:text (list x (+ y2 (* 1.2 h))) h (rtos x 2 0) 0.0 lay 1)
    (setq x (+ x step)))
  ;; northings: ticks and labels on the left and right edges
  (setq y gy)
  (while (<= y (+ y2 1e-6))
    (tf:line (list x1 y) (list (+ x1 cs) y) lay)
    (tf:line (list x2 y) (list (- x2 cs) y) lay)
    (tf:text (list (- x1 (* 1.2 h)) y) h (rtos y 2 0) (/ pi 2.0) lay 1)
    (tf:text (list (+ x2 (* 1.2 h)) y) h (rtos y 2 0) (/ pi 2.0) lay 1)
    (setq y (+ y step)))
  ;; crosses at the grid intersections inside the frame
  (setq x gx)
  (while (<= x (+ x2 1e-6))
    (setq y gy)
    (while (<= y (+ y2 1e-6))
      (if (and (> (- x x1) cs) (> (- x2 x) cs) (> (- y y1) cs) (> (- y2 y) cs))
        (progn
          (tf:line (list (- x cs) y) (list (+ x cs) y) lay)
          (tf:line (list x (- y cs)) (list x (+ y cs)) lay)))
      (setq y (+ y step)))
    (setq x (+ x step))))

(defun c:TFGRID (/ p1 p2)
  (tf:begin)
  (if (and (setq p1 (getpoint "\nFirst corner of the sheet frame: "))
           (setq p2 (getcorner p1 "\nOpposite corner: ")))
    (tf:grid-draw p1 p2))
  (tf:end))

(defun tf:north (x y s lay)
  ;; X Y = foot of the arrow, S = arrow length
  (tf:line (list x y) (list x (+ y s)) lay)
  (tf:pline (list (list x (+ y s))
                  (list (- x (* 0.15 s)) (+ y (* 0.6 s)))
                  (list x (+ y (* 0.72 s)))
                  (list (+ x (* 0.15 s)) (+ y (* 0.6 s))))
            T
            lay
            0.0)
  (tf:text (list x (+ y (* 1.25 s))) (* 0.3 s) "\\U+0634" 0.0 lay 1))

(defun c:TFFRAME (/ p1 p2 x1 y1 x2 y2 g lay lt ht no name vil gov cx y s ans)
  (tf:begin)
  (if (and (setq p1 (getpoint "\nFirst corner of the sheet frame: "))
           (setq p2 (getcorner p1 "\nOpposite corner: ")))
    (progn
      (setq x1 (min (car p1) (car p2))
            x2 (max (car p1) (car p2))
            y1 (min (cadr p1) (cadr p2))
            y2 (max (cadr p1) (cadr p2))
            g (tf:mm (tf:get "FRAME_MM"))
            lay (tf:lay "FRAME")
            lt (tf:lay "TITLE")
            ht (tf:h "H_TITLE")
            cx (/ (+ x1 x2) 2.0))
      ;; inner (thin) and outer (thick) frame
      (tf:pline (list (list x1 y1) (list x2 y1) (list x2 y2) (list x1 y2)) T lay 0.0)
      (tf:pline (list (list (- x1 g) (- y1 g))
                      (list (+ x2 g) (- y1 g))
                      (list (+ x2 g) (+ y2 g))
                      (list (- x1 g) (+ y2 g)))
                T
                lay
                (tf:mm 0.8))
      ;; title above the frame
      (setq no (getstring T "\nBlock number: ")
            name (getstring T "\nBlock name: ")
            vil (getstring T "\nVillage / town: ")
            gov (getstring T "\nGovernorate: ")
            y (+ y2 g (* 1.2 ht)))
      (tf:text (list cx y)
               (* 0.7 ht)
               (strcat "\\U+0645\\U+0642\\U+064A\\U+0627\\U+0633 \\U+0627\\U+0644\\U+0631\\U+0633\\U+0645 1:" (rtos (tf:get "SCALE") 2 0))
               0.0
               lt
               1)
      (setq y (+ y (* 1.8 ht))
            s (strcat "\\U+062D\\U+0648\\U+0636 \\U+0631\\U+0642\\U+0645 " no))
      (if (/= name "") (setq s (strcat s " - " name)))
      (tf:text (list cx y) ht s 0.0 lt 1)
      (setq y (+ y (* 1.8 ht))
            s "")
      (if (/= gov "") (setq s (strcat "\\U+0645\\U+062D\\U+0627\\U+0641\\U+0638\\U+0629 " gov)))
      (if (/= vil "")
        (setq s (if (= s "") vil (strcat s " - " vil))))
      (if (/= s "") (tf:text (list cx y) ht s 0.0 lt 1))
      ;; north arrow in the top-left corner inside the frame
      (tf:north (+ x1 (tf:mm 15.0)) (- y2 (tf:mm 32.0)) (tf:mm 20.0) lt)
      (initget "Y N")
      (setq ans (getkword "\nDraw the coordinate grid? [Y/N] <Y>: "))
      (if (/= ans "N") (tf:grid-draw p1 p2))))
  (tf:end))

(princ "\nTAFNISH loaded. Type TFHELP for the list of commands.")
(princ)
