; Draw with the keyboard. Click the screen, then use W, A, S and D.
; 1, 2 and 3 choose an ink, 0 rubs out, and C clears the screen.

SCREEN = $4000
READY  = $FF01          ; bit 0 is set when a key is waiting
KEY    = $FF02
PTR    = $10            ; and $11
COLOUR = $12
PX     = $13
PY     = $14
INK    = $15

        ORG $0600
        LDX #128        ; start in the middle
        LDY #128
        LDA #2
        STA INK
DRAW:   LDA INK
        JSR PLOT
WAIT:   LDA READY
        AND #1
        BEQ WAIT
        LDA KEY
        CMP #'0'
        BCC WAIT
        CMP #'4'
        BCS LETTER
        AND #3
        STA INK
        JMP DRAW

LETTER: AND #$DF        ; small letters become capitals
        CMP #'W'
        BNE NOT_W
        DEY
NOT_W:  CMP #'S'
        BNE NOT_S
        INY
NOT_S:  CMP #'A'
        BNE NOT_A
        DEX
NOT_A:  CMP #'D'
        BNE NOT_D
        INX
NOT_D:  CMP #'C'
        BNE DRAW
        JSR CLEAR
        JMP DRAW

; CLEAR: blanks all 64 pages of the screen. Keeps X and Y.
CLEAR:  STY PY
        LDA #0
        STA PTR
        LDA #>SCREEN
        STA PTR+1
        LDY #0
NEXT:   LDA #0
        STA (PTR),Y
        INY
        BNE NEXT
        INC PTR+1
        LDA PTR+1
        CMP #>SCREEN+$40
        BNE NEXT
        LDY PY
        RTS

; PLOT: sets the pixel at X, Y to colour A (0 to 3). Keeps X and Y.
PLOT:   STA COLOUR
        STX PX
        STY PY
        LDA #0          ; PTR = SCREEN + Y * 64
        STA PTR
        TYA
        LSR A
        ROR PTR
        LSR A
        ROR PTR
        ORA #>SCREEN
        STA PTR+1
        TXA             ; Y = X / 4, the byte within the row
        LSR A
        LSR A
        TAY
        TXA             ; X = which of the byte's four pixels
        AND #3
        PHA
        LDX COLOUR
        LDA FILL,X
        STA COLOUR
        PLA
        TAX
        LDA COLOUR      ; change only that pixel's two bits
        EOR (PTR),Y
        AND BITS,X
        EOR (PTR),Y
        STA (PTR),Y
        LDX PX
        LDY PY
        RTS

FILL:   .byte %00000000, %01010101, %10101010, %11111111
BITS:   .byte %11000000, %00110000, %00001100, %00000011
