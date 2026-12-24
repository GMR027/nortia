package com.nortia.app.data

import java.io.File
import java.io.FileOutputStream
import java.io.IOException

/**
 * Escribe en un temporal, lo asegura en disco y lo renombra encima del destino.
 * Si el proceso muere a mitad, queda el archivo anterior completo.
 */
fun File.writeTextAtomic(text: String) {
    parentFile?.mkdirs()
    val temp = File(parentFile, "$name.tmp")
    FileOutputStream(temp).use { output ->
        output.write(text.toByteArray(Charsets.UTF_8))
        output.flush()
        output.fd.sync()
    }
    if (!temp.renameTo(this)) {
        temp.delete()
        throw IOException("No se pudo reemplazar $name")
    }
}

/** Aparta un archivo ilegible para que la siguiente escritura no lo destruya. */
fun File.setAsideCorrupt() {
    if (!exists()) return
    val target = File(parentFile, "$name.corrupt")
    target.delete()
    renameTo(target)
}
