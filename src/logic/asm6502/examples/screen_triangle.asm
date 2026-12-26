; Draws a Sierpinski triangle, one pixel at a time.
; A pixel is lit when its X and Y share no bits: (X AND Y) = 0.

SCREEN = $4000          ; 256 x 256, 4 pixels per byte, 64 bytes per row
PTR    = $10            ; and $11: address of the row being drawn
COLOUR = $12
PX     = $13
PY     = $14

        ORG $0600
        LDY #0
ROW:    LDX #0
COLUMN: STY PY
        TXA
        AND PY
        BNE SKIP        ; X and Y share a bit: leave it blank

        TYA             ; colour 1, 2 or 3, changing down the screen
        LSR A
        LSR A
        LSR A
        LSR A
        LSR A
        LSR A
        BNE DRAW
        LDA #2
DRAW:   JSR PLOT

SKIP:   INX
        BNE COLUMN
        INY
        BNE ROW
DONE:   JMP DONE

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
